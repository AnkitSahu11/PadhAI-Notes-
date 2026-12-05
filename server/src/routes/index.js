import { Router } from 'express';
import authRoutes from './authRoutes.js';
import chatRoutes from './chatRoutes.js';
import documentRoutes from './documentRoutes.js';
import qaRoutes from './qaRoutes.js';
import studyRoutes from './studyRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'padhai-notes' });
});

router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/qa', qaRoutes);
router.use('/chat', chatRoutes);
router.use('/study', studyRoutes);

export default router;
