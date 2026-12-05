import { Type } from 'lucide-react';

export function OutputFontControl({ family, size, onToggleFamily, onToggleSize }) {
  return (
    <div
      className="inline-flex items-center rounded border border-border bg-paper-card p-0.5 text-xs"
      role="group"
      aria-label="Output typography controls"
    >
      <button
        type="button"
        onClick={onToggleFamily}
        title="Switch output reading font between Serif and Sans"
        className="inline-flex items-center gap-1 rounded-sm px-2 py-1 font-medium text-ink-secondary transition-colors hover:bg-paper-elevated hover:text-ink"
      >
        <Type className="h-3 w-3 text-accent" strokeWidth={1.75} aria-hidden="true" />
        <span className={family === 'serif' ? 'font-serif' : 'font-sans'}>
          {family === 'serif' ? 'Serif' : 'Sans'}
        </span>
      </button>
      <span className="h-3.5 w-px bg-border" aria-hidden="true" />
      <button
        type="button"
        onClick={onToggleSize}
        title="Toggle output reading size"
        className="rounded-sm px-2 py-1 font-mono text-[11px] font-medium text-ink-secondary transition-colors hover:bg-paper-elevated hover:text-ink"
      >
        {size === 'lg' ? 'A+' : 'A'}
      </button>
    </div>
  );
}
