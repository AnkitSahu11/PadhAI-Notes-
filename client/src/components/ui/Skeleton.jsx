export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded bg-paper-elevated ${className}`} aria-hidden="true" />;
}
