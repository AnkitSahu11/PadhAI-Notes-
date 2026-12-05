export function CitationChip({ source, active = false, onClick }) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(source)}
      className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors duration-150 ${
        active
          ? 'border-accent bg-accent text-white'
          : 'border-accent-border bg-accent-soft text-accent hover:border-accent hover:bg-accent/15'
      }`}
    >
      [{source.filename}, p.{source.pageNumber}]
    </button>
  );
}
