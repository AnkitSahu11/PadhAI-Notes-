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
  createConversationSchema,
  updateConversationSchema,
  sendMessageSchema,
} = await import('../src/validators/chatValidators.js');
const { setAiProvider } = await import('../src/services/aiService.js');
const { streamAssistantTurn } = await import('../src/services/chatService.js');
const { Message } = await import('../src/models/Message.js');
const { createApp } = await import('../src/app.js');

test('chatValidators enforce valid titles, documentIds, and message lengths', () => {
  const docId = new mongoose.Types.ObjectId().toString();
  assert.equal(createConversationSchema.safeParse({ documentIds: [docId] }).success, true);
  assert.equal(createConversationSchema.safeParse({ documentIds: ['bad'] }).success, false);

  assert.equal(updateConversationSchema.safeParse({}).success, false);
  assert.equal(updateConversationSchema.safeParse({ title: 'OS Revision' }).success, true);

  assert.equal(sendMessageSchema.safeParse({ content: 'x' }).success, false);
  assert.equal(sendMessageSchema.safeParse({ content: 'Explain virtual memory' }).success, true);
});

test('streamAssistantTurn streams deltas and persists message + sources', async () => {
  const userId = new mongoose.Types.ObjectId();
  const convId = new mongoose.Types.ObjectId();
  const docId = new mongoose.Types.ObjectId();
  const chunkId = new mongoose.Types.ObjectId();

  const origMessageCreate = Message.create;
  let savedAssistantPayload = null;
  let convSaved = false;

  Message.create = async (payload) => {
    savedAssistantPayload = payload;
    return {
      ...payload,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      toSafeObject() {
        return {
          id: this._id.toString(),
          conversationId: convId.toString(),
          role: this.role,
          content: this.content,
          sources: this.sources,
          createdAt: this.createdAt,
        };
      },
    };
  };

  setAiProvider({
    async embedTexts() {
      return [];
    },
    async generateText() {
      return '';
    },
    async *streamText() {
      yield 'Virtual memory separates ';
      yield 'logical and physical addresses [OS.pdf, p.8].';
    },
  });

  const fakeConversation = {
    _id: convId,
    title: 'Virtual memory',
    documentIds: [docId],
    lastMessageAt: new Date(),
    async save() {
      convSaved = true;
    },
    toSafeObject() {
      return {
        id: convId.toString(),
        title: this.title,
        documentIds: [docId.toString()],
        lastMessageAt: this.lastMessageAt,
      };
    },
  };

  try {
    const tokens = [];
    const result = await streamAssistantTurn({
      userId,
      conversation: fakeConversation,
      historyMessages: [],
      content: 'What is virtual memory?',
      retrievedChunks: [
        {
          chunkId: chunkId.toString(),
          documentId: docId.toString(),
          title: 'OS',
          filename: 'OS.pdf',
          pageNumber: 8,
          snippet: 'Virtual memory maps logical addresses to physical frames via page tables.',
          text: 'Virtual memory maps logical addresses to physical frames via page tables.',
          score: 0.94,
        },
      ],
      onToken: (delta) => tokens.push(delta),
    });

    assert.deepEqual(tokens, [
      'Virtual memory separates ',
      'logical and physical addresses [OS.pdf, p.8].',
    ]);
    assert.equal(convSaved, true);
    assert.equal(savedAssistantPayload.role, 'assistant');
    assert.equal(result.assistantMessage.sources.length, 1);
    assert.equal(result.assistantMessage.sources[0].pageNumber, 8);
  } finally {
    Message.create = origMessageCreate;
  }
});

test('chat routes require authentication', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/chat/conversations`);
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
