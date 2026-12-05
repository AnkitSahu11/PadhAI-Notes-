import mongoose from 'mongoose';
import { z } from 'zod';

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Enter a question of at least 2 characters')
    .max(2000, 'Question must be at most 2000 characters'),
  documentIds: z
    .array(
      z.string().refine((id) => mongoose.Types.ObjectId.isValid(id), {
        message: 'Invalid document ID in documentIds',
      })
    )
    .max(50, 'You can filter by at most 50 documents at once')
    .optional(),
});
