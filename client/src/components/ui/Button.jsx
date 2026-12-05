import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-accent text-white border border-accent hover:bg-accent-hover disabled:opacity-50',
  secondary:
    'bg-paper-card text-ink border border-border hover:border-border-strong hover:bg-paper-elevated disabled:opacity-50',
  ghost:
    'bg-transparent text-ink-secondary border border-transparent hover:bg-paper-elevated hover:text-ink disabled:opacity-50',
  danger:
    'bg-danger text-white border border-danger hover:bg-danger-hover disabled:opacity-50',
  'danger-outline':
    'bg-paper-card text-danger border border-danger-border hover:bg-danger-soft disabled:opacity-50',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </button>
  );
}
