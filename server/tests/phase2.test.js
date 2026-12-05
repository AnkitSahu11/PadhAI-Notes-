import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.MONGODB_URI = 'mongodb://localhost:27017/padhai_notes_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:5173';

const { chunkPages, estimateTokenCount } = await import('../src/services/chunkService.js');
const { extractPdfPages } = await import('../src/services/pdfService.js');
const { assertPdfMagicBytes } = await import('../src/middleware/upload.js');
const { createApp } = await import('../src/app.js');

/**
 * Builds a minimal valid 2-page PDF buffer using standard PDF 1.4 objects
 * so pdfjs-dist extraction can be verified without external fixture files.
 */
function buildTwoPagePdfBuffer(page1Text, page2Text) {
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream1 = `BT /F1 12 Tf 72 720 Td (${esc(page1Text)}) Tj ET`;
  const stream2 = `BT /F1 12 Tf 72 720 Td (${esc(page2Text)}) Tj ET`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n',
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream1, 'ascii')} >>\nstream\n${stream1}\nendstream\nendobj\n`,
    `6 0 obj\n<< /Length ${Buffer.byteLength(stream2, 'ascii')} >>\nstream\n${stream2}\nendstream\nendobj\n`,
    '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'ascii');
}

test('chunkPages preserves page boundaries, respects ~500 token cap, and applies overlap', () => {
  const sentence = 'Operating systems manage CPU scheduling, virtual memory paging, and file descriptors.';
  const longPage1 = Array.from({ length: 45 }, (_, i) => `Sentence ${i + 1}: ${sentence}`).join(' ');
  const page2 = 'Page two discusses deadlock avoidance using the Banker algorithm.';

  const chunks = chunkPages([
    { pageNumber: 1, text: longPage1 },
    { pageNumber: 2, text: page2 },
  ]);

  assert.ok(chunks.length >= 3, 'Expected page 1 to split into multiple chunks plus page 2');

  const page1Chunks = chunks.filter((c) => c.pageNumber === 1);
  const page2Chunks = chunks.filter((c) => c.pageNumber === 2);

  assert.ok(page1Chunks.length >= 2);
  assert.equal(page2Chunks.length, 1);

  for (const chunk of chunks) {
    assert.ok(chunk.tokenCount <= 520, `Chunk tokenCount ${chunk.tokenCount} exceeded limit`);
    assert.equal(chunk.tokenCount, estimateTokenCount(chunk.text));
  }

  // Verify sequential chunkIndex starting at 0
  chunks.forEach((chunk, idx) => {
    assert.equal(chunk.chunkIndex, idx);
  });

  // Verify overlap between consecutive page 1 chunks
  const tailWords = page1Chunks[0].text.split(/\s+/).slice(-10).join(' ');
  assert.ok(
    page1Chunks[1].text.includes(tailWords),
    'Expected second chunk on page 1 to start with overlap from first chunk'
  );
});

test('extractPdfPages extracts text per page with accurate 1-based page numbers', async () => {
  const pdfBuffer = buildTwoPagePdfBuffer(
    'First page covers relational algebra.',
    'Second page covers normalization forms.'
  );

  assert.doesNotThrow(() => assertPdfMagicBytes(pdfBuffer));

  const { pageCount, pages } = await extractPdfPages(pdfBuffer);
  assert.equal(pageCount, 2);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].pageNumber, 1);
  assert.match(pages[0].text, /relational algebra/i);
  assert.equal(pages[1].pageNumber, 2);
  assert.match(pages[1].text, /normalization forms/i);
});

test('assertPdfMagicBytes rejects non-PDF buffers', () => {
  assert.throws(() => assertPdfMagicBytes(Buffer.from('Not a PDF file')), {
    code: 'INVALID_FILE_SIGNATURE',
  });
});

test('documents endpoints require authentication', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/documents`);
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
