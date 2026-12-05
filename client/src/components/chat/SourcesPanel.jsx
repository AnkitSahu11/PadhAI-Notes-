import { useEffect, useRef, useState } from 'react';
import { Check, Copy, CornerDownRight, FileText, X } from 'lucide-react';
import { Badge } from '../ui';

export function SourcesPanel({
  sources = [],
  selectedChunkId,
  onSelectSource,
  onAskFollowUp,
  onCloseMobile,
}) {
  const cardRefs = useRef(new Map());
  const [copiedChunkId, setCopiedChunkId] = useState(null);

  useEffect(() => {
    if (!selectedChunkId) return;
    const node = cardRefs.current.get(selectedChunkId);
    node?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedChunkId]);

  async function copySnippet(e, source) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(
        `[${source.filename}, p.${source.pageNumber}]\n${source.snippet}`
      );
      setCopiedChunkId(source.chunkId);
      setTimeout(
        () => setCopiedChunkId((prev) => (prev === source.chunkId ? null : prev)),
        1500
      );
    } catch {
      // Ignore clipboard error
    }
  }

  return (
    <div className="flex h-full flex-col bg-paper-elevated/60">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="font-serif text-sm font-medium text-ink">Sources</h2>
          <p className="text-xs text-ink-muted">
            {sources.length > 0
              ? `${sources.length} cited ${sources.length === 1 ? 'excerpt' : 'excerpts'}`
              : 'Click a citation chip to inspect its excerpt'}
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sources panel"
            className="rounded p-1 text-ink-muted hover:bg-paper-hover hover:text-ink lg:hidden"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {sources.length === 0 ? (
          <div className="rounded border border-dashed border-border-strong bg-paper p-4 text-xs leading-relaxed text-ink-muted">
            When an answer references your PDFs, the matching paragraphs and page numbers appear
            here so you can verify every claim.
          </div>
        ) : (
          sources.map((source) => {
            const isActive = selectedChunkId === source.chunkId;
            const isCopied = copiedChunkId === source.chunkId;

            return (
              <div
                key={source.chunkId}
                ref={(el) => {
                  if (el) cardRefs.current.set(source.chunkId, el);
                  else cardRefs.current.delete(source.chunkId);
                }}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSource?.(source)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSource?.(source);
                  }
                }}
                className={`w-full cursor-pointer rounded border p-3.5 text-left transition-colors duration-150 ${
                  isActive
                    ? 'border-accent border-l-2 border-l-accent bg-paper-card'
                    : 'border-border bg-paper-card/80 hover:border-border-strong hover:bg-paper-card'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <FileText
                      className="h-3.5 w-3.5 shrink-0 text-accent"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                    <span className="truncate text-xs font-medium text-ink">
                      {source.filename}
                    </span>
                  </div>
                  <Badge tone={isActive ? 'accent' : 'neutral'} mono>
                    p.{source.pageNumber}
                  </Badge>
                </div>

                <p className="mt-2 whitespace-pre-line font-serif text-[13.5px] leading-relaxed text-ink-secondary">
                  {source.snippet}
                </p>

                <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2">
                  <button
                    type="button"
                    onClick={(e) => copySnippet(e, source)}
                    className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-accent" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-accent">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                        <span>Copy quote</span>
                      </>
                    )}
                  </button>

                  {onAskFollowUp && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAskFollowUp(source);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                    >
                      <CornerDownRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>Ask about p.{source.pageNumber}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
