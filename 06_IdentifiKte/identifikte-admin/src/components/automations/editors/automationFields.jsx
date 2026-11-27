export const Field = ({ label, children }) => (
  <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
    {label}
    <span className="mt-1.5 block">{children}</span>
  </label>
);
export const inputClass =
  'h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary';
export const compactClass =
  'h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary';
export const recipientLabel = (item, catalog) =>
  catalog.find((entry) => entry.type === item?.type)?.label || item?.type || 'Destinatarios';
