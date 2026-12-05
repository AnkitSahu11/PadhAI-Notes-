import { askGroundedQuestion } from '../services/ragService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const askQuestion = asyncHandler(async (req, res) => {
  const { question, documentIds } = req.body;
  const result = await askGroundedQuestion({
    userId: req.userId,
    question,
    documentIds,
  });

  res.status(200).json(result);
});
