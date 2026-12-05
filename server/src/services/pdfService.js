import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { AppError } from '../utils/AppError.js';

function reconstructPageText(textContent) {
  const items = textContent?.items || [];
  if (items.length === 0) return '';

  const parts = [];
  let lastY = null;

  for (const item of items) {
    if (!('str' in item)) continue;
    const str = item.str;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      parts.push('\n');
    } else if (parts.length > 0 && !parts[parts.length - 1].endsWith('\n') && !parts[parts.length - 1].endsWith(' ') && !str.startsWith(' ')) {
      parts.push(' ');
    }

    parts.push(str);
    if (item.hasEOL) {
      parts.push('\n');
    }
    if (y !== null) {
      lastY = y;
    }
  }

  return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
}

/**
 * Extracts text page-by-page from a PDF buffer while preserving 1-based page numbers.
 */
export async function extractPdfPages(buffer, { onProgress } = {}) {
  const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  let loadingTask;
  let pdf;
  try {
    loadingTask = getDocument({
      data: uint8,
      verbosity: 0,
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
    });
    pdf = await loadingTask.promise;
  } catch (err) {
    await loadingTask?.destroy?.().catch(() => {});
    if (err?.name === 'PasswordException') {
      throw new AppError(
        'This PDF is password-protected. Please remove the password and upload again.',
        400,
        'PDF_PASSWORD_PROTECTED'
      );
    }
    throw new AppError(
      'Could not read this PDF file. It may be corrupted or unsupported.',
      400,
      'PDF_PARSE_ERROR'
    );
  }

  try {
    const pageCount = pdf.numPages;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = reconstructPageText(textContent);
      pages.push({ pageNumber, text });
      page.cleanup();

      if (typeof onProgress === 'function') {
        await onProgress(pageNumber, pageCount);
      }
    }

    return { pageCount, pages };
  } finally {
    await pdf?.cleanup?.();
    await loadingTask?.destroy?.();
  }
}
