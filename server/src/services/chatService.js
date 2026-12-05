import { Conversation } from '../models/Conversation.js';
import { Document } from '../models/Document.js';
import { Message } from '../models/Message.js';
import { AppError } from '../utils/AppError.js';
import { aiService } from './aiService.js';
import {
  GROUNDED_SYSTEM_PROMPT,
  NOT_FOUND_MESSAGE,
  buildContextPrompt,
  isNotFoundAnswer,
  retrieveTopChunks,
  sanitizePublicSources,
} from './ragService.js';

function deriveConversationTitle(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 56) return clean;
  return `${clean.slice(0, 55).trimEnd()}…`;
}

async function validateOwnedDocumentIds(userId, documentIds) {
  if (!documentIds || documentIds.length === 0) return [];
  const owned = await Document.find({ _id: { $in: documentIds }, userId }).select('_id');
  if (owned.length !== new Set(documentIds).size) {
    throw new AppError(
      'One or more selected documents were not found in your library.',
      400,
      'INVALID_DOCUMENT_SCOPE'
    );
  }
  return owned.map((d) => d._id);
}

export async function listConversations(userId) {
  const items = await Conversation.find({ userId }).sort({ lastMessageAt: -1 });
  return items.map((c) => c.toSafeObject());
}

export async function createConversation(userId, { title, documentIds } = {}) {
  const validDocIds = await validateOwnedDocumentIds(userId, documentIds);
  const conversation = await Conversation.create({
    userId,
    title: title?.trim() || 'New conversation',
    documentIds: validDocIds,
    lastMessageAt: new Date(),
  });
  return conversation.toSafeObject();
}

export async function getConversationWithMessages(userId, conversationId) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId });
  if (!conversation) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  const messages = await Message.find({ userId, conversationId: conversation._id }).sort({
    createdAt: 1,
  });

  return {
    conversation: conversation.toSafeObject(),
    messages: messages.map((m) => m.toSafeObject()),
  };
}

export async function updateConversation(userId, conversationId, { title, documentIds }) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId });
  if (!conversation) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  if (title !== undefined) {
    conversation.title = title.trim();
  }
  if (documentIds !== undefined) {
    conversation.documentIds = await validateOwnedDocumentIds(userId, documentIds);
  }

  await conversation.save();
  return conversation.toSafeObject();
}

export async function deleteConversation(userId, conversationId) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId });
  if (!conversation) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  await Message.deleteMany({ userId, conversationId: conversation._id });
  await Conversation.deleteOne({ _id: conversation._id, userId });
}

export async function prepareStreamingTurn({ userId, conversationId, content, documentIds }) {
  const conversation = await Conversation.findOne({ _id: conversationId, userId });
  if (!conversation) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  if (documentIds !== undefined) {
    conversation.documentIds = await validateOwnedDocumentIds(userId, documentIds);
  }

  const activeDocIds = (conversation.documentIds || []).map((id) => id.toString());

  // Retrieve recent turns for conversational continuity before saving current turn
  const recentHistory = await Message.find({ userId, conversationId: conversation._id })
    .sort({ createdAt: -1 })
    .limit(6)
    .select('role content');
  const historyMessages = recentHistory.reverse().map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Retrieve relevant chunks BEFORE committing SSE headers so setup errors return JSON
  const retrievedChunks = await retrieveTopChunks({
    userId,
    question: content,
    documentIds: activeDocIds,
  });

  const userMessage = await Message.create({
    userId,
    conversationId: conversation._id,
    role: 'user',
    content,
    sources: [],
  });

  if (conversation.title === 'New conversation') {
    conversation.title = deriveConversationTitle(content);
  }
  conversation.lastMessageAt = new Date();
  await conversation.save();

  return {
    conversation,
    userMessage: userMessage.toSafeObject(),
    historyMessages,
    retrievedChunks,
  };
}

export async function streamAssistantTurn({
  userId,
  conversation,
  historyMessages,
  content,
  retrievedChunks,
  onToken,
  signal,
}) {
  if (retrievedChunks.length === 0) {
    onToken(NOT_FOUND_MESSAGE);

    const assistantMessage = await Message.create({
      userId,
      conversationId: conversation._id,
      role: 'assistant',
      content: NOT_FOUND_MESSAGE,
      sources: [],
    });

    conversation.lastMessageAt = new Date();
    await conversation.save();

    return {
      assistantMessage: assistantMessage.toSafeObject(),
      conversation: conversation.toSafeObject(),
    };
  }

  const llmMessages = [
    ...historyMessages,
    {
      role: 'user',
      content: buildContextPrompt(content, retrievedChunks),
    },
  ];

  let fullText = '';
  for await (const delta of aiService.streamText({
    systemInstruction: GROUNDED_SYSTEM_PROMPT,
    messages: llmMessages,
    temperature: 0.15,
    signal,
  })) {
    fullText += delta;
    onToken(delta);
  }

  const finalContent = fullText.trim() || NOT_FOUND_MESSAGE;
  const finalSources = isNotFoundAnswer(finalContent)
    ? []
    : sanitizePublicSources(retrievedChunks);

  const assistantMessage = await Message.create({
    userId,
    conversationId: conversation._id,
    role: 'assistant',
    content: finalContent,
    sources: finalSources,
  });

  conversation.lastMessageAt = new Date();
  await conversation.save();

  return {
    assistantMessage: assistantMessage.toSafeObject(),
    conversation: conversation.toSafeObject(),
  };
}
