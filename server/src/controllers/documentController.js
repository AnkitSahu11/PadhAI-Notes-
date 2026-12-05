import { assertPdfMagicBytes } from '../middleware/upload.js';
import {
  deleteUserDocument,
  getUserDocument,
  getUserDocumentChunks,
  listUserDocuments,
  reindexUserDocument,
  startDocumentIngestion,
} from '../services/documentService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listDocuments = asyncHandler(async (req, res) => {
  const documents = await listUserDocuments(req.userId);
  res.status(200).json({ documents });
});

export const getDocument = asyncHandler(async (req, res) => {
  const document = await getUserDocument(req.userId, req.params.id);
  res.status(200).json({ document });
});

export const getDocumentChunks = asyncHandler(async (req, res) => {
  const result = await getUserDocumentChunks(req.userId, req.params.id);
  res.status(200).json(result);
});

export const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please choose a PDF file to upload.', 400, 'FILE_REQUIRED');
  }

  assertPdfMagicBytes(req.file.buffer);

  const document = await startDocumentIngestion({
    userId: req.userId,
    file: req.file,
    title: req.body?.title,
  });

  res.status(202).json({ document });
});

export const reindexDocument = asyncHandler(async (req, res) => {
  const document = await reindexUserDocument(req.userId, req.params.id);
  res.status(202).json({ document });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  await deleteUserDocument(req.userId, req.params.id);
  res.status(200).json({ ok: true, message: 'Document deleted.' });
});
