export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <div
      className={`rounded-lg border border-border bg-paper-card ${padding} ${className}`}
    >
      {children}
    </div>
  );
}
