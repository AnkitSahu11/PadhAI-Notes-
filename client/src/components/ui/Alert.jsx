import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error: {
    box: 'border-danger-border bg-danger-soft text-danger',
    Icon: AlertCircle,
  },
  success: {
    box: 'border-accent-border bg-accent-soft text-accent',
    Icon: CheckCircle2,
  },
  info: {
    box: 'border-border bg-paper-elevated text-ink-secondary',
    Icon: Info,
  },
};

export function Alert({ variant = 'info', title, children, className = '' }) {
  const { box, Icon } = STYLES[variant] || STYLES.info;
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded border px-3.5 py-2.5 text-sm ${box} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        <div className="text-xs leading-relaxed opacity-95">{children}</div>
      </div>
    </div>
  );
}
