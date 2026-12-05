import { Router } from 'express';
import { askQuestion } from '../controllers/qaController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { askQuestionSchema } from '../validators/qaValidators.js';

const router = Router();

router.use(requireAuth);
router.post('/ask', aiLimiter, validate(askQuestionSchema), askQuestion);

export default router;
