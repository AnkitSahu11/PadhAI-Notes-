import { Check, Filter } from 'lucide-react';

export function DocumentScopePicker({ documents, selectedIds, onToggle, onClearAll }) {
  const readyDocs = documents.filter((d) => d.status === 'ready' && d.indexedEmbeddings);
  const allSelected = selectedIds.length === 0;

  if (readyDocs.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
        <Filter className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
        <span>Scope:</span>
      </span>

      <button
        type="button"
        onClick={onClearAll}
        className={`rounded-sm border px-2 py-1 text-xs font-medium transition-colors duration-150 ${
          allSelected
            ? 'border-accent bg-accent-soft text-accent'
            : 'border-border bg-paper-card text-ink-secondary hover:border-border-strong'
        }`}
      >
        All notes ({readyDocs.length})
      </button>

      {readyDocs.map((doc) => {
        const selected = selectedIds.includes(doc.id);
        return (
          <button
            key={doc.id}
            type="button"
            onClick={() => onToggle(doc.id)}
            className={`inline-flex max-w-[200px] items-center gap-1 rounded-sm border px-2 py-1 text-xs transition-colors duration-150 ${
              selected
                ? 'border-accent bg-accent-soft font-medium text-accent'
                : 'border-border bg-paper-card text-ink-secondary hover:border-border-strong'
            }`}
            title={doc.title}
          >
            {selected && <Check className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />}
            <span className="truncate">{doc.title}</span>
          </button>
        );
      })}
    </div>
  );
}
