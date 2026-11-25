export function Card({ children, className = '' }) {
  return (
    <section className={`overflow-hidden rounded-xl border border-border bg-surface/75 ${className}`}>
      {children}
    </section>
  );
}
