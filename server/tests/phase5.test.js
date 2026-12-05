import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.MONGODB_URI = 'mongodb://localhost:27017/padhai_notes_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:5173';

const {
  shortNotesSchema,
  practiceQuestionsSchema,
} = await import('../src/validators/studyValidators.js');
const {
  parsePracticeQuestionsResponse,
  generateShortNotes,
  generatePracticeQuestions,
} = await import('../src/services/studyService.js');
const { setAiProvider } = await import('../src/services/aiService.js');
const { Document } = await import('../src/models/Document.js');
const { Chunk } = await import('../src/models/Chunk.js');
const { createApp } = await import('../src/app.js');

test('studyValidators check documentId, topic, and page ranges', () => {
  const docId = new mongoose.Types.ObjectId().toString();

  assert.equal(shortNotesSchema.safeParse({ documentId: 'bad', topic: 'CPU' }).success, false);
  assert.equal(shortNotesSchema.safeParse({ documentId: docId, topic: 'a' }).success, false);
  assert.equal(
    shortNotesSchema.safeParse({ documentId: docId, topic: 'Deadlock avoidance' }).success,
    true
  );

  assert.equal(
    practiceQuestionsSchema.safeParse({ documentId: docId, startPage: 10, endPage: 5 }).success,
    false
  );
  assert.equal(
    practiceQuestionsSchema.safeParse({
      documentId: docId,
      chapter: 'Chapter 2',
      startPage: 5,
      endPage: 12,
    }).success,
    true
  );
});

test('parsePracticeQuestionsResponse parses JSON and fenced JSON into 5 questions', () => {
  const fenced = [
    '```json',
    JSON.stringify({
      questions: [
        { question: 'Q1', answer: 'A1', pageNumber: 2 },
        { question: 'Q2', answer: 'A2', pageNumber: 3 },
        { question: 'Q3', answer: 'A3', pageNumber: 4 },
        { question: 'Q4', answer: 'A4', pageNumber: 5 },
        { question: 'Q5', answer: 'A5', pageNumber: 6 },
      ],
    }),
    '```',
  ].join('\n');

  const parsed = parsePracticeQuestionsResponse(fenced);
  assert.equal(parsed.length, 5);
  assert.equal(parsed[0].number, 1);
  assert.equal(parsed[4].pageNumber, 6);
});

test('generateShortNotes and generatePracticeQuestions return grounded outputs', async () => {
  const userId = new mongoose.Types.ObjectId();
  const docId = new mongoose.Types.ObjectId();
  const chunkId = new mongoose.Types.ObjectId();

  const origDocFindOne = Document.findOne;
  const origDocFind = Document.find;
  const origChunkAgg = Chunk.aggregate;
  const origChunkFind = Chunk.find;

  Document.findOne = async () => ({
    _id: docId,
    title: 'DBMS Notes',
    filename: 'DBMS.pdf',
    pageCount: 25,
    status: 'ready',
    indexedEmbeddings: true,
  });
  Document.find = () => ({
    select: async () => [{ _id: docId, title: 'DBMS Notes', filename: 'DBMS.pdf' }],
  });
  Chunk.aggregate = async () => [
    {
      _id: chunkId,
      documentId: docId,
      pageNumber: 7,
      chunkIndex: 1,
      text: '2NF removes partial dependencies; 3NF removes transitive dependencies.',
      score: 0.9,
    },
  ];
  Chunk.find = () => ({
    sort: () => ({
      limit: async () => [
        {
          _id: chunkId,
          documentId: docId,
          pageNumber: 7,
          chunkIndex: 1,
          text: '2NF removes partial dependencies; 3NF removes transitive dependencies.',
        },
      ],
    }),
  });

  setAiProvider({
    async embedTexts(texts) {
      return texts.map(() => [0.2, 0.3]);
    },
    async generateText({ messages }) {
      const prompt = messages[0]?.content || '';
      if (prompt.includes('Make 5 practice questions')) {
        return JSON.stringify({
          questions: [
            { question: 'What does 2NF eliminate?', answer: 'Partial dependencies.', pageNumber: 7 },
            { question: 'What does 3NF eliminate?', answer: 'Transitive dependencies.', pageNumber: 7 },
            { question: 'Does 3NF require 2NF?', answer: 'Yes, 3NF builds on 2NF.', pageNumber: 7 },
            { question: 'Give an example anomaly.', answer: 'Update anomaly.', pageNumber: 7 },
            { question: 'Define functional dependency.', answer: 'A determines B.', pageNumber: 7 },
          ],
        });
      }
      return 'Key Concepts:\n- 2NF removes partial dependencies [DBMS.pdf, p.7].';
    },
    async *streamText() {},
  });

  try {
    const notesRes = await generateShortNotes({
      userId,
      documentId: docId.toString(),
      topic: 'Normalization',
    });
    assert.match(notesRes.notes, /\[DBMS\.pdf, p\.7\]/);
    assert.equal(notesRes.sources.length, 1);

    const quizRes = await generatePracticeQuestions({
      userId,
      documentId: docId.toString(),
      startPage: 5,
      endPage: 10,
    });
    assert.equal(quizRes.questions.length, 5);
    assert.equal(quizRes.questions[0].pageNumber, 7);
  } finally {
    Document.findOne = origDocFindOne;
    Document.find = origDocFind;
    Chunk.aggregate = origChunkAgg;
    Chunk.find = origChunkFind;
  }
});

test('study routes require authentication', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/study/short-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
