import { Link } from 'react-router-dom';
import { FileText, Loader2, MessageSquareText, NotebookPen, Trash2 } from 'lucide-react';
import { Badge, Button } from '../ui';
import { formatBytes, formatShortDate } from '../../lib/formatters';

const STAGE_LABELS = {
  uploading: 'Uploading',
  reading: 'Reading pages',
  indexing: 'Indexing chunks',
  ready: 'Ready',
  failed: 'Failed',
};

export function DocumentRow({ doc, onDeleteClick, onInspectChunks, onReindex }) {
  const isProcessing = doc.status === 'processing';
  const isFailed = doc.status === 'failed';
  const stageLabel = STAGE_LABELS[doc.processingStage] || 'Processing';
  const needsVectorIndex = doc.status === 'ready' && !doc.indexedEmbeddings;
  const isQueryable = doc.status === 'ready' && doc.indexedEmbeddings;

  return (
    <div className="flex flex-col justify-between gap-3 border-b border-border px-4 py-3.5 transition-colors duration-150 last:border-b-0 hover:bg-paper-elevated/35 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-paper-elevated text-ink-secondary">
          <FileText className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium text-ink">{doc.title}</p>
            {doc.status === 'ready' && <Badge tone="accent">Ready</Badge>}
            {isProcessing && (
              <Badge tone="warning">
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <span>{stageLabel}</span>
              </Badge>
            )}
            {isFailed && <Badge tone="danger">Failed</Badge>}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
            <span className="truncate font-mono text-[11px]">{doc.filename}</span>
            <span>{formatBytes(doc.fileSize)}</span>
            {doc.pageCount > 0 && <span>{doc.pageCount} pages</span>}
            {doc.chunkCount > 0 && (
              <button
                type="button"
                onClick={() => onInspectChunks(doc)}
                className="text-accent hover:underline"
              >
                {doc.chunkCount} chunks
              </button>
            )}
            <span>{formatShortDate(doc.createdAt)}</span>
          </div>

          {isProcessing && (
            <div className="mt-2 max-w-xs space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${Math.max(8, doc.progress || 0)}%` }}
                />
              </div>
              <p className="font-mono text-[11px] text-ink-muted">
                {stageLabel} · {doc.progress || 0}%
              </p>
            </div>
          )}

          {isFailed && doc.errorMessage && (
            <p className="mt-1.5 text-xs text-danger">{doc.errorMessage}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {isQueryable && (
          <>
            <Link to={`/chat?doc=${doc.id}`}>
              <Button variant="secondary" size="sm">
                <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                <span>Ask</span>
              </Button>
            </Link>
            <Link to={`/study?doc=${doc.id}`}>
              <Button variant="secondary" size="sm">
                <NotebookPen className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                <span>Study</span>
              </Button>
            </Link>
          </>
        )}
        {needsVectorIndex && onReindex && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onReindex(doc)}
          >
            Index vectors
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDeleteClick(doc)}
          aria-label={`Delete ${doc.title}`}
          className="text-ink-muted hover:text-danger"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          <span className="sm:sr-only">Delete</span>
        </Button>
      </div>
    </div>
  );
}
