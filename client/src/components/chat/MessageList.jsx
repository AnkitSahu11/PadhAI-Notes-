import { useEffect, useRef, useState } from 'react';
import { BookOpenCheck, Check, Copy } from 'lucide-react';
import { CitationChip } from './CitationChip';
import { FormattedProse, Skeleton } from '../ui';

export function MessageList({
  messages,
  streaming,
  selectedChunkId,
  onCitationClick,
  onOpenSources,
  proseClass = 'font-serif text-[15px] leading-[1.72]',
}) {
  const bottomRef = useRef(null);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, streaming]);

  async function handleCopy(msg) {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1600);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const isStreamingThis = Boolean(msg.isStreaming);
        const isCopied = copiedId === msg.id;

        return (
          <article
            key={msg.id}
            className={`rounded border px-4 py-3.5 transition-colors duration-150 ${
              isUser
                ? 'border-border bg-paper-elevated'
                : 'border-border bg-paper-card'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p
                className={`text-[11px] font-medium uppercase tracking-wide ${
                  isUser ? 'text-ink-muted' : 'text-accent'
                }`}
              >
                {isUser ? 'You' : 'From your notes'}
              </p>

              <div className="flex items-center gap-2">
                {isStreamingThis && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-accent">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                    Writing…
                  </span>
                )}

                {!isUser && !isStreamingThis && msg.content && (
                  <>
                    {msg.sources?.length > 0 && onOpenSources && (
                      <button
                        type="button"
                        onClick={() => onOpenSources(msg.sources)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-muted transition-colors hover:bg-paper-elevated hover:text-ink"
                      >
                        <BookOpenCheck className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                        <span>{msg.sources.length} sources</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(msg)}
                      aria-label="Copy answer"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-muted transition-colors hover:bg-paper-elevated hover:text-ink"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-accent" strokeWidth={1.75} aria-hidden="true" />
                          <span className="text-accent">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>

            {isUser ? (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {msg.content}
              </p>
            ) : !msg.content && isStreamingThis ? (
              <div className="mt-2.5 space-y-2">
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : (
              <>
                <div className="mt-2">
                  <FormattedProse
                    content={msg.content}
                    sources={msg.sources}
                    selectedChunkId={selectedChunkId}
                    onCitationClick={onCitationClick}
                    className={proseClass}
                  />
                </div>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-border pt-2.5">
                    {msg.sources.map((src) => (
                      <CitationChip
                        key={src.chunkId}
                        source={src}
                        active={selectedChunkId === src.chunkId}
                        onClick={(s) => onCitationClick(s, msg.sources)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </article>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
