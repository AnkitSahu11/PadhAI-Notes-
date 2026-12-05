import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const isPdfMime = file.mimetype === 'application/pdf';
  const hasPdfExtension = file.originalname?.toLowerCase().endsWith('.pdf');

  if (!isPdfMime && !hasPdfExtension) {
    return cb(new AppError('Only PDF files are allowed (.pdf).', 400, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

export const pdfUpload = multer({
  storage,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
  fileFilter,
});

export function assertPdfMagicBytes(buffer) {
  if (!buffer || buffer.length < 5) {
    throw new AppError('Uploaded file is empty or corrupted.', 400, 'INVALID_PDF');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new AppError(
      'The uploaded file is not a valid PDF document.',
      400,
      'INVALID_FILE_SIGNATURE'
    );
  }
}
