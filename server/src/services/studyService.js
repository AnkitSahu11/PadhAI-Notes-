import { Chunk } from '../models/Chunk.js';
import { Document } from '../models/Document.js';
import { AppError } from '../utils/AppError.js';
import { aiService } from './aiService.js';
import {
  NOT_FOUND_MESSAGE,
  isNotFoundAnswer,
  retrieveTopChunks,
  sanitizePublicSources,
} from './ragService.js';

function makeSnippet(text, maxLength = 420) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

async function assertReadyDocument(userId, documentId) {
  const doc = await Document.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found in your library.', 404, 'DOCUMENT_NOT_FOUND');
  }
  if (doc.status !== 'ready') {
    throw new AppError(
      'This document is not ready yet. Wait for processing to finish.',
      400,
      'DOCUMENT_NOT_READY'
    );
  }
  return doc;
}

function formatExcerpts(sources) {
  return sources
    .map((s, i) => `[Excerpt ${i + 1}] File: ${s.filename} | Page: ${s.pageNumber}\n${s.text}`)
    .join('\n\n---\n\n');
}

export function parsePracticeQuestionsResponse(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsed = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        parsed = JSON.parse(arrayMatch[0]);
      } catch {
        parsed = null;
      }
    }
  }

  const list = Array.isArray(parsed) ? parsed : parsed?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }

  return list.slice(0, 5).map((item, idx) => ({
    number: idx + 1,
    question: String(item.question || '').trim(),
    answer: String(item.answer || '').trim(),
    pageNumber: Number.isFinite(Number(item.pageNumber)) ? Number(item.pageNumber) : null,
  }));
}

export async function generateShortNotes({ userId, documentId, topic }) {
  const doc = await assertReadyDocument(userId, documentId);

  let sources = [];
  if (doc.indexedEmbeddings) {
    sources = await retrieveTopChunks({
      userId,
      question: topic,
      documentIds: [documentId],
      limit: 6,
    });
  } else {
    throw new AppError(
      'This document does not have vector embeddings yet. Click "Index vectors" in Library first.',
      400,
      'DOCUMENT_NOT_EMBEDDED'
    );
  }

  if (sources.length === 0) {
    return {
      document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
      topic,
      notes: NOT_FOUND_MESSAGE,
      sources: [],
    };
  }

  const systemInstruction = [
    'You are an academic study assistant creating concise revision notes for a student.',
    'Rules:',
    '1. Use ONLY the provided document excerpts. Do not add external facts.',
    `2. If the requested topic is not covered in the excerpts, reply exactly with: "${NOT_FOUND_MESSAGE}"`,
    '3. Organize the notes clearly with short headings (e.g., Key Concepts, Important Details, Quick Takeaways) using clean plain text or bullet points.',
    '4. Include inline page citations like [filename, p.X] after points.',
  ].join('\n');

  const prompt = `Create short revision notes on the topic "${topic}" using only these excerpts:\n\n${formatExcerpts(
    sources
  )}`;

  const notes = await aiService.generateText({
    systemInstruction,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    maxOutputTokens: 1400,
  });

  return {
    document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
    topic,
    notes,
    sources: isNotFoundAnswer(notes) ? [] : sanitizePublicSources(sources),
  };
}

export async function generatePracticeQuestions({
  userId,
  documentId,
  chapter,
  startPage,
  endPage,
}) {
  const doc = await assertReadyDocument(userId, documentId);

  let sources = [];
  const hasPageRange = startPage !== undefined || endPage !== undefined;

  if (chapter && !hasPageRange && doc.indexedEmbeddings) {
    sources = await retrieveTopChunks({
      userId,
      question: chapter,
      documentIds: [documentId],
      limit: 6,
    });
  } else {
    const pageFilter = {};
    if (startPage !== undefined) pageFilter.$gte = startPage;
    if (endPage !== undefined) pageFilter.$lte = endPage;

    const query = {
      userId,
      documentId: doc._id,
      ...(Object.keys(pageFilter).length > 0 ? { pageNumber: pageFilter } : {}),
    };

    const chunks = await Chunk.find(query).sort({ chunkIndex: 1 }).limit(8);
    sources = chunks.map((c) => ({
      chunkId: c._id.toString(),
      documentId: doc._id.toString(),
      title: doc.title,
      filename: doc.filename,
      pageNumber: c.pageNumber,
      snippet: makeSnippet(c.text),
      text: c.text,
      score: null,
    }));
  }

  if (sources.length === 0) {
    return {
      document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
      chapter: chapter || '',
      questions: [],
      message: NOT_FOUND_MESSAGE,
      sources: [],
    };
  }

  const focusLabel = chapter
    ? `focusing on "${chapter}"`
    : hasPageRange
      ? `covering pages ${startPage || 1} to ${endPage || doc.pageCount}`
      : 'covering the provided chapter excerpts';

  const systemInstruction = [
    'You are an academic exam-prep assistant.',
    'Generate exactly 5 practice questions and concise model answers grounded ONLY in the provided excerpts.',
    'If the excerpts do not contain enough material for the requested chapter/topic, return {"notFound": true}.',
    'Otherwise return valid JSON ONLY (no markdown fences) with this exact shape:',
    '{"questions":[{"question":"...","answer":"...","pageNumber":12}]}',
    'Include a mix of conceptual, short-answer, and application questions when supported by the text.',
  ].join('\n');

  const prompt = `Make 5 practice questions ${focusLabel} from "${doc.filename}" using ONLY these excerpts:\n\n${formatExcerpts(
    sources
  )}`;

  const raw = await aiService.generateText({
    systemInstruction,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.25,
    maxOutputTokens: 1600,
  });

  if (raw.includes('"notFound"') || isNotFoundAnswer(raw)) {
    return {
      document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
      chapter: chapter || '',
      questions: [],
      message: NOT_FOUND_MESSAGE,
      sources: [],
    };
  }

  const questions = parsePracticeQuestionsResponse(raw);
  if (!questions) {
    return {
      document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
      chapter: chapter || '',
      questions: [],
      rawFallback: raw,
      sources: sanitizePublicSources(sources),
    };
  }

  return {
    document: { id: doc._id.toString(), title: doc.title, filename: doc.filename },
    chapter: chapter || '',
    questions,
    sources: sanitizePublicSources(sources),
  };
}
