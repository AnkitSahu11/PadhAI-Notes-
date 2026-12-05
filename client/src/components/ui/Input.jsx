import { useId } from 'react';

export function Input({
  label,
  error,
  hint,
  id: providedId,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`w-full h-10 rounded border bg-paper-card px-3 text-sm text-ink placeholder:text-ink-subtle transition-colors duration-150 disabled:bg-paper-elevated disabled:text-ink-muted ${
          error
            ? 'border-danger focus-visible:outline-danger/40'
            : 'border-border hover:border-border-strong focus:border-accent'
        } ${className}`}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
