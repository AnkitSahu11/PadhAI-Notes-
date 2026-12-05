import { Router } from 'express';
import {
  deleteAccount,
  getMe,
  login,
  logout,
  refresh,
  signup,
  updatePassword,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  loginSchema,
  signupSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/signup', authLimiter, validate(signupSchema), signup);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/refresh', authLimiter, refresh);
router.post('/logout', logout);

router.get('/me', requireAuth, getMe);
router.patch('/password', requireAuth, validate(changePasswordSchema), updatePassword);
router.delete('/account', requireAuth, validate(deleteAccountSchema), deleteAccount);

export default router;
