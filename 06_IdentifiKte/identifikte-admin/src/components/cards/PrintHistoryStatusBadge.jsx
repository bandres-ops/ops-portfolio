const labels = { DRAFT: 'Borrador', PREPARING: 'Preparando', READY: 'Disponible', COMPLETED: 'Cerrado', FAILED: 'Con fallos', EXPIRED: 'Vencido' };
export const printJobLabel = (id) => `Lote · ${String(id).slice(0, 8).toUpperCase()}`;

export default function PrintHistoryStatusBadge({ status }) {
  const color = status === 'EXPIRED' ? 'border-warning/25 bg-warning/10 text-warning'
    : status === 'FAILED' ? 'border-danger/25 bg-danger/10 text-danger'
      : status === 'READY' ? 'border-brand-primary/25 bg-brand-primary/10 text-brand-primary'
        : 'border-border bg-background text-text-secondary';
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${color}`}>{labels[status] || 'Por revisar'}</span>;
}
