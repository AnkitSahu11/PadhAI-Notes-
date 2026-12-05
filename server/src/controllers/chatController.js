import {
  createConversation,
  deleteConversation,
  getConversationWithMessages,
  listConversations,
  prepareStreamingTurn,
  streamAssistantTurn,
  updateConversation,
} from '../services/chatService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function writeSseEvent(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export const getConversations = asyncHandler(async (req, res) => {
  const conversations = await listConversations(req.userId);
  res.status(200).json({ conversations });
});

export const postConversation = asyncHandler(async (req, res) => {
  const conversation = await createConversation(req.userId, req.body);
  res.status(201).json({ conversation });
});

export const getConversation = asyncHandler(async (req, res) => {
  const data = await getConversationWithMessages(req.userId, req.params.id);
  res.status(200).json(data);
});

export const patchConversation = asyncHandler(async (req, res) => {
  const conversation = await updateConversation(req.userId, req.params.id, req.body);
  res.status(200).json({ conversation });
});

export const removeConversation = asyncHandler(async (req, res) => {
  await deleteConversation(req.userId, req.params.id);
  res.status(200).json({ ok: true });
});

export const sendMessageStream = asyncHandler(async (req, res) => {
  const { content, documentIds } = req.body;

  const prepared = await prepareStreamingTurn({
    userId: req.userId,
    conversationId: req.params.id,
    content,
    documentIds,
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  let clientDisconnected = false;

  req.on('close', () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  });

  try {
    writeSseEvent(res, 'user_message', {
      message: prepared.userMessage,
      conversation: prepared.conversation.toSafeObject(),
    });

    const result = await streamAssistantTurn({
      userId: req.userId,
      conversation: prepared.conversation,
      historyMessages: prepared.historyMessages,
      content,
      retrievedChunks: prepared.retrievedChunks,
      signal: abortController.signal,
      onToken: (delta) => {
        if (!clientDisconnected && !res.writableEnded) {
          writeSseEvent(res, 'token', { delta });
        }
      },
    });

    if (!clientDisconnected && !res.writableEnded) {
      writeSseEvent(res, 'done', result);
      res.end();
    }
  } catch (err) {
    if (err?.name === 'AbortError' || clientDisconnected) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.writableEnded) {
      writeSseEvent(res, 'error', {
        message: err?.message || 'Streaming response failed. Please try again.',
      });
      res.end();
    }
  }
});
