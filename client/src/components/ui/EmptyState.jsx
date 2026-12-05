export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-start justify-center rounded-lg border border-dashed border-border-strong bg-paper-elevated/40 p-8 text-left">
      {Icon && (
        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded border border-border bg-paper-card text-ink-muted">
          <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </div>
      )}
      <h3 className="font-serif text-base font-medium text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
