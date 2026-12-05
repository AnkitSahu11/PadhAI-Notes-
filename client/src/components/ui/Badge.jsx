const TONES = {
  neutral: 'bg-paper-elevated text-ink-secondary border-border',
  accent: 'bg-accent-soft text-accent border-accent-border',
  danger: 'bg-danger-soft text-danger border-danger-border',
  warning: 'bg-warning-soft text-warning border-warning-border',
};

export function Badge({ children, tone = 'neutral', mono = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-medium ${
        mono ? 'font-mono text-[11px]' : ''
      } ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
