import { Router } from 'express';
import {
  createPracticeQuestions,
  createShortNotes,
} from '../controllers/studyController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import {
  practiceQuestionsSchema,
  shortNotesSchema,
} from '../validators/studyValidators.js';

const router = Router();

router.use(requireAuth);
router.post('/short-notes', aiLimiter, validate(shortNotesSchema), createShortNotes);
router.post(
  '/practice-questions',
  aiLimiter,
  validate(practiceQuestionsSchema),
  createPracticeQuestions
);

export default router;
