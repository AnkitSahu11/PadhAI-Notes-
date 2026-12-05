import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Chunk } from '../models/Chunk.js';
import { Document } from '../models/Document.js';
import { AppError } from '../utils/AppError.js';
import { aiService } from './aiService.js';

export const VECTOR_INDEX_NAME = 'vector_index';
export const TOP_K_CHUNKS = 5;
export const NOT_FOUND_MESSAGE = "I couldn't find this in your notes.";

export async function ensureVectorSearchIndex() {
  try {
    await Chunk.createCollection().catch(() => {});
    const existing = await Chunk.collection.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
    if (existing.length > 0) return;

    await Chunk.collection.createSearchIndex({
      name: VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: {
        fields: [
          {
            type: 'vector',
            path: 'embedding',
            numDimensions: env.EMBEDDING_DIMENSIONS,
            similarity: 'cosine',
          },
          { type: 'filter', path: 'userId' },
          { type: 'filter', path: 'documentId' },
        ],
      },
    });
    console.log(`Created Atlas Vector Search index "${VECTOR_INDEX_NAME}" on chunks`);
  } catch (err) {
    console.warn(`Could not verify/create Atlas Vector Search index: ${err?.message || err}`);
  }
}

export const GROUNDED_SYSTEM_PROMPT = [
  'You are a careful academic study assistant for PadhAI Notes.',
  'Follow these rules strictly:',
  '1. Answer ONLY using the provided context excerpts from the student’s uploaded PDFs.',
  '2. Do NOT use outside knowledge, assumptions, or facts not explicitly stated in the excerpts.',
  `3. If the answer is not present in the provided excerpts, reply exactly with: "${NOT_FOUND_MESSAGE}"`,
  '4. Include inline page citations in the exact format [filename, p.X] (for example: [Unit 3 notes.pdf, p.14]) after each supported point.',
  '5. Keep answers clear, well-structured, and concise.',
].join('\n');

function buildSnippet(text, maxLength = 420) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export function buildContextPrompt(question, sources) {
  const contextBlocks = sources
    .map(
      (s, i) =>
        `[Excerpt ${i + 1}] File: ${s.filename} | Page: ${s.pageNumber}\n${s.text}`
    )
    .join('\n\n---\n\n');

  return `Context excerpts from uploaded notes:\n\n${contextBlocks}\n\n---\n\nStudent question: ${question}`;
}

export async function resolveScopedDocuments(userId, documentIds) {
  const query = {
    userId,
    status: 'ready',
    indexedEmbeddings: true,
  };

  if (documentIds && documentIds.length > 0) {
    query._id = { $in: documentIds };
  }

  const docs = await Document.find(query).select('_id title filename');
  return docs;
}

export async function retrieveTopChunks({
  userId,
  question,
  documentIds,
  limit = TOP_K_CHUNKS,
}) {
  const scopedDocs = await resolveScopedDocuments(userId, documentIds);
  if (scopedDocs.length === 0) {
    return [];
  }

  const scopedIds = scopedDocs.map((d) => d._id);
  const docMap = new Map(scopedDocs.map((d) => [d._id.toString(), d]));

  const [queryVector] = await aiService.embedTexts([question], {
    taskType: 'RETRIEVAL_QUERY',
  });

  if (!queryVector || queryVector.length === 0) {
    throw new AppError('Failed to embed your question.', 502, 'EMBEDDING_FAILED');
  }

  const filter = {
    userId: new mongoose.Types.ObjectId(userId),
    ...(documentIds && documentIds.length > 0
      ? { documentId: { $in: scopedIds } }
      : {}),
  };

  let rawHits;
  try {
    rawHits = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: 'embedding',
          queryVector,
          numCandidates: Math.max(100, limit * 15),
          limit,
          filter,
        },
      },
      {
        $project: {
          _id: 1,
          documentId: 1,
          pageNumber: 1,
          chunkIndex: 1,
          text: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]);
  } catch (err) {
    const msg = err?.message || '';
    if (
      msg.includes('$vectorSearch') ||
      msg.includes('index') ||
      err?.code === 8 ||
      err?.codeName === 'UnknownError'
    ) {
      throw new AppError(
        'Atlas Vector Search index "vector_index" is not ready on the chunks collection. Create it in MongoDB Atlas Search & Vector Search and wait until status is Active.',
        503,
        'VECTOR_INDEX_MISSING'
      );
    }
    throw err;
  }

  if (rawHits.length === 0 && typeof Chunk.collection?.listSearchIndexes === 'function') {
    try {
      const indexes = await Chunk.collection.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
      if (indexes.length === 0) {
        throw new AppError(
          'Atlas Vector Search index "vector_index" is missing on the chunks collection.',
          503,
          'VECTOR_INDEX_MISSING'
        );
      }
      const status = indexes[0]?.status;
      if (status && status !== 'READY') {
        throw new AppError(
          `Atlas Vector Search index "vector_index" is currently ${status}. Wait a minute until it becomes READY and try again.`,
          503,
          'VECTOR_INDEX_BUILDING'
        );
      }
    } catch (indexErr) {
      if (indexErr instanceof AppError) throw indexErr;
    }
  }

  return rawHits
    .map((hit) => {
      const doc = docMap.get(hit.documentId.toString());
      if (!doc) return null;
      return {
        chunkId: hit._id.toString(),
        documentId: doc._id.toString(),
        title: doc.title,
        filename: doc.filename,
        pageNumber: hit.pageNumber,
        snippet: buildSnippet(hit.text),
        text: hit.text,
        score: typeof hit.score === 'number' ? Number(hit.score.toFixed(4)) : null,
      };
    })
    .filter(Boolean);
}

export function sanitizePublicSources(sources) {
  return sources.map(({ chunkId, documentId, title, filename, pageNumber, snippet, score }) => ({
    chunkId,
    documentId,
    title,
    filename,
    pageNumber,
    snippet,
    score,
  }));
}

export function isNotFoundAnswer(answer) {
  return answer.toLowerCase().includes("couldn't find this in your notes");
}

export async function askGroundedQuestion({ userId, question, documentIds }) {
  const retrieved = await retrieveTopChunks({ userId, question, documentIds });

  if (retrieved.length === 0) {
    return {
      answer: NOT_FOUND_MESSAGE,
      sources: [],
    };
  }

  const prompt = buildContextPrompt(question, retrieved);
  const answer = await aiService.generateText({
    systemInstruction: GROUNDED_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.15,
  });

  return {
    answer,
    sources: isNotFoundAnswer(answer) ? [] : sanitizePublicSources(retrieved),
  };
}
