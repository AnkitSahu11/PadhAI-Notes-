import { Router } from 'express';
import {
  deleteDocument,
  getDocument,
  getDocumentChunks,
  listDocuments,
  reindexDocument,
  uploadDocument,
} from '../controllers/documentController.js';
import { requireAuth } from '../middleware/auth.js';
import { pdfUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  documentIdParamSchema,
  uploadDocumentBodySchema,
} from '../validators/documentValidators.js';

const router = Router();

router.use(requireAuth);

router.get('/', listDocuments);
router.post(
  '/',
  pdfUpload.single('file'),
  validate(uploadDocumentBodySchema),
  uploadDocument
);
router.get('/:id', validate(documentIdParamSchema, 'params'), getDocument);
router.get('/:id/chunks', validate(documentIdParamSchema, 'params'), getDocumentChunks);
router.post('/:id/reindex', validate(documentIdParamSchema, 'params'), reindexDocument);
router.delete('/:id', validate(documentIdParamSchema, 'params'), deleteDocument);

export default router;
