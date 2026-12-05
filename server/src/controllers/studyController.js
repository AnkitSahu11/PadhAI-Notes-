import {
  generatePracticeQuestions,
  generateShortNotes,
} from '../services/studyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createShortNotes = asyncHandler(async (req, res) => {
  const result = await generateShortNotes({
    userId: req.userId,
    documentId: req.body.documentId,
    topic: req.body.topic,
  });
  res.status(200).json(result);
});

export const createPracticeQuestions = asyncHandler(async (req, res) => {
  const result = await generatePracticeQuestions({
    userId: req.userId,
    documentId: req.body.documentId,
    chapter: req.body.chapter,
    startPage: req.body.startPage,
    endPage: req.body.endPage,
  });
  res.status(200).json(result);
});
