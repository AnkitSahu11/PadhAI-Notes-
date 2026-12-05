import { Chunk } from '../models/Chunk.js';
import { Conversation } from '../models/Conversation.js';
import { Document } from '../models/Document.js';
import { AppError } from '../utils/AppError.js';
import { aiService } from './aiService.js';
import { chunkPages } from './chunkService.js';
import { extractPdfPages } from './pdfService.js';

function deriveTitleFromFilename(filename) {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160) || 'Untitled notes';
}

export async function listUserDocuments(userId) {
  const docs = await Document.find({ userId }).sort({ createdAt: -1 });
  return docs.map((doc) => doc.toSafeObject());
}

export async function getUserDocument(userId, documentId) {
  const doc = await Document.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  return doc.toSafeObject();
}

export async function getUserDocumentChunks(userId, documentId) {
  const doc = await Document.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  const chunks = await Chunk.find({ userId, documentId: doc._id })
    .sort({ chunkIndex: 1 })
    .select('pageNumber chunkIndex text tokenCount');

  return {
    document: doc.toSafeObject(),
    chunks: chunks.map((c) => ({
      id: c._id.toString(),
      pageNumber: c.pageNumber,
      chunkIndex: c.chunkIndex,
      text: c.text,
      tokenCount: c.tokenCount,
    })),
  };
}

/**
 * Creates the initial Document record and kicks off async extraction + chunking
 * so the client can track real progress across reading -> indexing -> ready.
 */
export async function startDocumentIngestion({ userId, file, title }) {
  const resolvedTitle = title?.trim() || deriveTitleFromFilename(file.originalname);

  const doc = await Document.create({
    userId,
    title: resolvedTitle,
    filename: file.originalname,
    fileSize: file.size,
    status: 'processing',
    processingStage: 'reading',
    progress: 10,
  });

  // Process asynchronously in the background after responding 202 Accepted
  setImmediate(() => {
    processPdfDocument(doc._id, userId, file.buffer).catch((err) => {
      console.error(`[Ingestion error for doc ${doc._id}]:`, err);
    });
  });

  return doc.toSafeObject();
}

export async function processPdfDocument(documentId, userId, buffer) {
  try {
    let lastProgressUpdate = 0;

    const { pageCount, pages } = await extractPdfPages(buffer, {
      onProgress: async (currentPage, totalPages) => {
        const mapped = 10 + Math.round((currentPage / Math.max(1, totalPages)) * 45);
        if (mapped - lastProgressUpdate >= 10 || currentPage === totalPages) {
          lastProgressUpdate = mapped;
          await Document.updateOne(
            { _id: documentId, userId },
            {
              $set: {
                pageCount: totalPages,
                processingStage: 'reading',
                progress: mapped,
              },
            }
          );
        }
      },
    });

    const totalExtractedChars = pages.reduce((sum, p) => sum + p.text.trim().length, 0);
    if (totalExtractedChars === 0) {
      throw new AppError(
        'No readable text was found in this PDF. Scanned image-only PDFs are not supported without OCR.',
        422,
        'NO_EXTRACTABLE_TEXT'
      );
    }

    await Document.updateOne(
      { _id: documentId, userId },
      {
        $set: {
          pageCount,
          processingStage: 'indexing',
          progress: 65,
        },
      }
    );

    const chunks = chunkPages(pages);
    if (chunks.length === 0) {
      throw new AppError(
        'Could not create text chunks from this PDF.',
        422,
        'NO_CHUNKS_CREATED'
      );
    }

    let lastEmbedProgress = 65;
    const embeddings = await aiService.embedTexts(
      chunks.map((c) => c.text),
      {
        taskType: 'RETRIEVAL_DOCUMENT',
        onBatchProgress: async (done, total) => {
          const pct = 65 + Math.round((done / Math.max(1, total)) * 27);
          if (pct - lastEmbedProgress >= 5 || done === total) {
            lastEmbedProgress = pct;
            await Document.updateOne(
              { _id: documentId, userId },
              { $set: { progress: Math.min(92, pct) } }
            );
          }
        },
      }
    );

    const chunkDocs = chunks.map((chunk, idx) => ({
      userId,
      documentId,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      tokenCount: chunk.tokenCount,
      embedding: embeddings[idx] || [],
    }));

    // Insert in batches to keep memory and BSON payload size bounded
    const BATCH_SIZE = 200;
    for (let i = 0; i < chunkDocs.length; i += BATCH_SIZE) {
      const batch = chunkDocs.slice(i, i + BATCH_SIZE);
      await Chunk.insertMany(batch, { ordered: true });
      const pct = 92 + Math.round(((i + batch.length) / chunkDocs.length) * 7);
      await Document.updateOne(
        { _id: documentId, userId },
        { $set: { progress: Math.min(99, pct) } }
      );
    }

    await Document.updateOne(
      { _id: documentId, userId },
      {
        $set: {
          status: 'ready',
          processingStage: 'ready',
          progress: 100,
          pageCount,
          chunkCount: chunkDocs.length,
          indexedEmbeddings: true,
          errorMessage: '',
        },
      }
    );
  } catch (err) {
    await Document.updateOne(
      { _id: documentId, userId },
      {
        $set: {
          status: 'failed',
          processingStage: 'failed',
          progress: 0,
          errorMessage:
            err?.message || 'Processing failed. Please delete this file and try uploading again.',
        },
      }
    );
  }
}

export async function reindexUserDocument(userId, documentId) {
  const doc = await Document.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const chunks = await Chunk.find({ userId, documentId: doc._id }).sort({ chunkIndex: 1 });
  if (chunks.length === 0) {
    throw new AppError(
      'No extracted chunks exist for this document. Delete it and upload the PDF again.',
      400,
      'NO_CHUNKS_TO_INDEX'
    );
  }

  doc.status = 'processing';
  doc.processingStage = 'indexing';
  doc.progress = 65;
  doc.errorMessage = '';
  await doc.save();

  setImmediate(async () => {
    try {
      const embeddings = await aiService.embedTexts(
        chunks.map((c) => c.text),
        {
          taskType: 'RETRIEVAL_DOCUMENT',
          onBatchProgress: async (done, total) => {
            const pct = 65 + Math.round((done / Math.max(1, total)) * 30);
            await Document.updateOne(
              { _id: doc._id, userId },
              { $set: { progress: Math.min(95, pct) } }
            );
          },
        }
      );

      const ops = chunks.map((chunk, idx) => ({
        updateOne: {
          filter: { _id: chunk._id, userId },
          update: { $set: { embedding: embeddings[idx] || [] } },
        },
      }));
      await Chunk.bulkWrite(ops);

      await Document.updateOne(
        { _id: doc._id, userId },
        {
          $set: {
            status: 'ready',
            processingStage: 'ready',
            progress: 100,
            indexedEmbeddings: true,
            errorMessage: '',
          },
        }
      );
    } catch (err) {
      await Document.updateOne(
        { _id: doc._id, userId },
        {
          $set: {
            status: 'failed',
            processingStage: 'failed',
            progress: 0,
            errorMessage: err?.message || 'Vector indexing failed.',
          },
        }
      );
    }
  });

  return doc.toSafeObject();
}

export async function deleteUserDocument(userId, documentId) {
  const doc = await Document.findOne({ _id: documentId, userId });
  if (!doc) {
    throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  await Chunk.deleteMany({ userId, documentId: doc._id });
  await Conversation.updateMany({ userId }, { $pull: { documentIds: doc._id } });
  await Document.deleteOne({ _id: doc._id, userId });
}
