import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, RotateCcw } from 'lucide-react';
import { Badge, Button, Card, FormattedProse } from '../ui';

export function StudyOutput({ result, proseClass = 'font-serif text-[15px] leading-[1.72]' }) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState({});
  const [draftAnswers, setDraftAnswers] = useState({});
  const [selfChecks, setSelfChecks] = useState({}); // { [num]: 'got_it' | 'review' }
  const [selectedSourceId, setSelectedSourceId] = useState(null);

  if (!result) return null;

  async function handleCopy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  function toggleAnswer(num) {
    setRevealed((prev) => ({ ...prev, [num]: !prev[num] }));
  }

  function toggleCheck(num, status) {
    setSelfChecks((prev) => ({
      ...prev,
      [num]: prev[num] === status ? undefined : status,
    }));
  }

  function resetQuiz() {
    setRevealed({});
    setDraftAnswers({});
    setSelfChecks({});
  }

  const questions = result.questions || [];
  const checkedCount = questions.filter((q) => Boolean(selfChecks[q.number])).length;
  const gotItCount = questions.filter((q) => selfChecks[q.number] === 'got_it').length;

  const allRevealed =
    result.mode === 'questions' &&
    questions.length > 0 &&
    questions.every((q) => revealed[q.number]);

  function toggleAllAnswers() {
    if (!questions.length) return;
    const nextState = {};
    if (!allRevealed) {
      for (const q of questions) nextState[q.number] = true;
    }
    setRevealed(nextState);
  }

  const copyPayload =
    result.mode === 'notes'
      ? result.notes
      : questions
          .map((q) => `${q.number}. ${q.question}\nAnswer: ${q.answer}`)
          .join('\n\n') || result.rawFallback || result.message || '';

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
          <div>
            <p className="font-mono text-xs text-ink-muted">{result.document.filename}</p>
            <h2 className="mt-0.5 font-serif text-lg font-medium text-ink">
              {result.mode === 'notes'
                ? `Short notes: ${result.topic}`
                : result.chapter
                  ? `5 practice questions: ${result.chapter}`
                  : '5 practice questions'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {result.mode === 'questions' && questions.length > 0 && (
              <>
                <Button variant="secondary" size="sm" onClick={toggleAllAnswers}>
                  {allRevealed ? 'Hide all answers' : 'Reveal all answers'}
                </Button>
                {(checkedCount > 0 || Object.keys(draftAnswers).length > 0 || Object.values(revealed).some(Boolean)) && (
                  <Button variant="ghost" size="sm" onClick={resetQuiz} title="Reset quiz attempt">
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    <span>Reset</span>
                  </Button>
                )}
              </>
            )}
            {copyPayload && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleCopy(copyPayload)}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {result.mode === 'questions' && questions.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-paper px-3.5 py-2 text-xs">
            <span className="text-ink-muted">
              Self-check progress:{' '}
              <strong className="font-medium text-ink">
                {checkedCount} / {questions.length}
              </strong>{' '}
              reviewed
              {gotItCount > 0 ? ` · ${gotItCount} mastered` : ''}
            </span>
            <div className="h-1.5 w-36 overflow-hidden rounded-full bg-paper-elevated">
              <div
                className="h-full bg-accent transition-all duration-150"
                style={{ width: `${Math.round((checkedCount / questions.length) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {result.mode === 'notes' ? (
          <div className="mt-4">
            <FormattedProse
              content={result.notes}
              sources={result.sources}
              selectedChunkId={selectedSourceId}
              onCitationClick={(src) => setSelectedSourceId(src.chunkId)}
              className={proseClass}
            />
          </div>
        ) : questions.length > 0 ? (
          <ol className="mt-4 space-y-4">
            {questions.map((q) => {
              const isOpen = Boolean(revealed[q.number]);
              const checkStatus = selfChecks[q.number];

              return (
                <li
                  key={q.number}
                  className={`rounded border p-4 transition-colors duration-150 ${
                    checkStatus === 'got_it'
                      ? 'border-accent-border bg-accent-soft/25'
                      : checkStatus === 'review'
                        ? 'border-warning-border bg-warning-soft/30'
                        : 'border-border bg-paper'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className={`font-medium text-ink ${proseClass}`}>
                      <span className="mr-1.5 font-mono text-xs text-accent">Q{q.number}.</span>
                      {q.question}
                    </p>
                    {q.pageNumber && (
                      <Badge tone="neutral" mono className="shrink-0">
                        p.{q.pageNumber}
                      </Badge>
                    )}
                  </div>

                  <div className="mt-3">
                    <label htmlFor={`draft-${q.number}`} className="sr-only">
                      Your practice answer for question {q.number}
                    </label>
                    <textarea
                      id={`draft-${q.number}`}
                      rows={2}
                      value={draftAnswers[q.number] || ''}
                      onChange={(e) =>
                        setDraftAnswers((prev) => ({ ...prev, [q.number]: e.target.value }))
                      }
                      placeholder="Jot down your answer before checking…"
                      className="w-full resize-y rounded border border-border bg-paper-card px-3 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent"
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleAnswer(q.number)}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                    >
                      {isOpen ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Hide answer</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Show answer</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleCheck(q.number, 'got_it')}
                        className={`rounded-sm border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          checkStatus === 'got_it'
                            ? 'border-accent bg-accent text-white'
                            : 'border-border bg-paper-card text-ink-muted hover:border-accent hover:text-ink'
                        }`}
                      >
                        Got it
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCheck(q.number, 'review')}
                        className={`rounded-sm border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          checkStatus === 'review'
                            ? 'border-warning bg-warning text-white'
                            : 'border-border bg-paper-card text-ink-muted hover:border-warning hover:text-ink'
                        }`}
                      >
                        Review again
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-3 border-t border-border pt-3">
                      <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-accent">
                        Model answer
                      </p>
                      <FormattedProse
                        content={q.answer}
                        sources={result.sources}
                        selectedChunkId={selectedSourceId}
                        onCitationClick={(src) => setSelectedSourceId(src.chunkId)}
                        className={proseClass}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="mt-4">
            <FormattedProse
              content={result.rawFallback || result.message}
              sources={result.sources}
              className={proseClass}
            />
          </div>
        )}
      </Card>

      {result.sources && result.sources.length > 0 && (
        <section aria-label="Source excerpts used">
          <h3 className="mb-2 font-serif text-sm font-medium text-ink">
            Source excerpts ({result.sources.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {result.sources.map((src) => {
              const active = selectedSourceId === src.chunkId;
              return (
                <button
                  key={src.chunkId}
                  type="button"
                  onClick={() => setSelectedSourceId(active ? null : src.chunkId)}
                  className={`rounded border p-3 text-left transition-colors duration-150 ${
                    active
                      ? 'border-accent border-l-2 border-l-accent bg-paper-card'
                      : 'border-border bg-paper-card/70 hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-ink-muted">
                      {src.filename}
                    </span>
                    <Badge tone={active ? 'accent' : 'neutral'} mono>
                      p.{src.pageNumber}
                    </Badge>
                  </div>
                  <p className="mt-1.5 font-serif text-[13px] leading-relaxed text-ink-secondary">
                    {src.snippet}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
