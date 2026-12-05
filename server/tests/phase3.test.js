import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.MONGODB_URI = 'mongodb://localhost:27017/padhai_notes_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:5173';

const { askQuestionSchema } = await import('../src/validators/qaValidators.js');
const { setAiProvider } = await import('../src/services/aiService.js');
const {
  GROUNDED_SYSTEM_PROMPT,
  NOT_FOUND_MESSAGE,
  askGroundedQuestion,
  buildContextPrompt,
} = await import('../src/services/ragService.js');
const { Document } = await import('../src/models/Document.js');
const { Chunk } = await import('../src/models/Chunk.js');
const { createApp } = await import('../src/app.js');

test('qaValidators validate question length and ObjectId documentIds', () => {
  assert.equal(askQuestionSchema.safeParse({ question: 'a' }).success, false);
  assert.equal(
    askQuestionSchema.safeParse({ question: 'What is thrashing?', documentIds: ['bad-id'] })
      .success,
    false
  );

  const validId = new mongoose.Types.ObjectId().toString();
  const ok = askQuestionSchema.safeParse({
    question: '  Explain paging vs segmentation  ',
    documentIds: [validId],
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data.question, 'Explain paging vs segmentation');
});

test('buildContextPrompt includes filenames, page numbers, and refusal rule', () => {
  assert.match(GROUNDED_SYSTEM_PROMPT, /I couldn't find this in your notes\./);
  const prompt = buildContextPrompt('What is a semaphore?', [
    {
      filename: 'OS_Unit2.pdf',
      pageNumber: 19,
      text: 'A semaphore is an integer synchronization variable accessed via wait and signal.',
    },
  ]);
  assert.match(prompt, /File: OS_Unit2\.pdf \| Page: 19/);
  assert.match(prompt, /Student question: What is a semaphore\?/);
});

test('askGroundedQuestion returns grounded answer + sources and suppresses sources on not-found', async () => {
  const userId = new mongoose.Types.ObjectId();
  const docId = new mongoose.Types.ObjectId();
  const chunkId = new mongoose.Types.ObjectId();

  const origDocFind = Document.find;
  const origChunkAggregate = Chunk.aggregate;

  let generateCalls = 0;

  setAiProvider({
    async embedTexts(texts) {
      return texts.map(() => [0.1, 0.2, 0.3]);
    },
    async generateText() {
      generateCalls += 1;
      return 'Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait [OS_Notes.pdf, p.12].';
    },
    async *streamText() {},
  });

  try {
    // Case 1: No indexed docs -> short-circuit without calling generateText
    Document.find = () => ({ select: async () => [] });
    const emptyResult = await askGroundedQuestion({ userId, question: 'What is deadlock?' });
    assert.equal(emptyResult.answer, NOT_FOUND_MESSAGE);
    assert.deepEqual(emptyResult.sources, []);
    assert.equal(generateCalls, 0);

    // Case 2: Matching chunk returned -> grounded answer + citation metadata
    Document.find = () => ({
      select: async () => [{ _id: docId, title: 'OS Notes', filename: 'OS_Notes.pdf' }],
    });
    Chunk.aggregate = async () => [
      {
        _id: chunkId,
        documentId: docId,
        pageNumber: 12,
        chunkIndex: 3,
        text: 'Coffman conditions for deadlock: mutual exclusion, hold and wait, no preemption, circular wait.',
        score: 0.91234,
      },
    ];

    const foundResult = await askGroundedQuestion({ userId, question: 'List deadlock conditions' });
    assert.equal(generateCalls, 1);
    assert.match(foundResult.answer, /\[OS_Notes\.pdf, p\.12\]/);
    assert.equal(foundResult.sources.length, 1);
    assert.equal(foundResult.sources[0].filename, 'OS_Notes.pdf');
    assert.equal(foundResult.sources[0].pageNumber, 12);
    assert.equal(foundResult.sources[0].score, 0.9123);

    // Case 3: LLM replies with not-found fallback -> sources cleared
    setAiProvider({
      async embedTexts(texts) {
        return texts.map(() => [0.1, 0.2, 0.3]);
      },
      async generateText() {
        return NOT_FOUND_MESSAGE;
      },
      async *streamText() {},
    });

    const missingResult = await askGroundedQuestion({ userId, question: 'What is quantum gravity?' });
    assert.equal(missingResult.answer, NOT_FOUND_MESSAGE);
    assert.deepEqual(missingResult.sources, []);
  } finally {
    Document.find = origDocFind;
    Chunk.aggregate = origChunkAggregate;
  }
});

test('POST /api/qa/ask requires authentication', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/qa/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Explain paging' }),
    });
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
