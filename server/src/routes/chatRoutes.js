import { Router } from 'express';
import {
  getConversation,
  getConversations,
  patchConversation,
  postConversation,
  removeConversation,
  sendMessageStream,
} from '../controllers/chatController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import {
  conversationIdParamSchema,
  createConversationSchema,
  sendMessageSchema,
  updateConversationSchema,
} from '../validators/chatValidators.js';

const router = Router();

router.use(requireAuth);

router.get('/conversations', getConversations);
router.post('/conversations', validate(createConversationSchema), postConversation);
router.get(
  '/conversations/:id',
  validate(conversationIdParamSchema, 'params'),
  getConversation
);
router.patch(
  '/conversations/:id',
  validate(conversationIdParamSchema, 'params'),
  validate(updateConversationSchema),
  patchConversation
);
router.delete(
  '/conversations/:id',
  validate(conversationIdParamSchema, 'params'),
  removeConversation
);
router.post(
  '/conversations/:id/messages',
  aiLimiter,
  validate(conversationIdParamSchema, 'params'),
  validate(sendMessageSchema),
  sendMessageStream
);

export default router;
