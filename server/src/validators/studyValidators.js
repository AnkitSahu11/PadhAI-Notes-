import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdString = z
  .string()
  .refine((id) => mongoose.Types.ObjectId.isValid(id), { message: 'Invalid document ID' });

export const shortNotesSchema = z.object({
  documentId: objectIdString,
  topic: z
    .string()
    .trim()
    .min(2, 'Enter a topic of at least 2 characters')
    .max(200, 'Topic must be at most 200 characters'),
});

export const practiceQuestionsSchema = z
  .object({
    documentId: objectIdString,
    chapter: z
      .string()
      .trim()
      .max(200, 'Chapter or topic must be at most 200 characters')
      .optional()
      .default(''),
    startPage: z.coerce.number().int().min(1).optional(),
    endPage: z.coerce.number().int().min(1).optional(),
  })
  .refine(
    (data) =>
      data.startPage === undefined ||
      data.endPage === undefined ||
      data.startPage <= data.endPage,
    {
      message: 'Start page must be less than or equal to end page',
      path: ['endPage'],
    }
  );
