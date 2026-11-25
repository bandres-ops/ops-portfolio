import { Input } from '../../ui/Input';
export function BillingInput({ label, help, value, onChange }) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[165px_minmax(0,1fr)] md:items-start">
      <span>{label}</span>
      <span>
        <Input value={value} onChange={onChange} />
        <small className="mt-1 block text-xs font-normal text-text-muted">{help}</small>
      </span>
    </label>
  );
}
