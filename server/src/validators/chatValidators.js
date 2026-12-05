import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdString = z
  .string()
  .refine((id) => mongoose.Types.ObjectId.isValid(id), { message: 'Invalid ID' });

export const conversationIdParamSchema = z.object({
  id: objectIdString,
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  documentIds: z.array(objectIdString).max(50).optional(),
});

export const updateConversationSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(160).optional(),
    documentIds: z.array(objectIdString).max(50).optional(),
  })
  .refine((data) => data.title !== undefined || data.documentIds !== undefined, {
    message: 'Provide title or documentIds to update',
  });

export const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Enter a question of at least 2 characters')
    .max(2000, 'Question must be at most 2000 characters'),
  documentIds: z.array(objectIdString).max(50).optional(),
});
