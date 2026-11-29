import { useState } from 'react';
const initial = () => ({ amount: '', currency: 'ARS', method: 'bank_transfer', reference: '',
  paidAt: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  note: '', idempotencyKey: crypto.randomUUID() });
const control = 'mt-1 w-full rounded-lg border border-border bg-background p-2 text-text-primary';

export default function CommissionPaymentForm({ create, busy }) {
  const [form, setForm] = useState(initial);
  const [notice, setNotice] = useState('');
  const set = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
  const save = async (event) => {
    event.preventDefault(); setNotice('');
    const paidAt = new Date(form.paidAt);
    if (!Number.isFinite(paidAt.getTime())) { setNotice('Revisá la fecha del pago.'); return; }
    const payment = await create({ ...form, amount: form.amount.replace(',', '.'), paidAt: paidAt.toISOString() });
    if (payment) { setForm(initial()); setNotice('Pago registrado como informado. Adjuntá el comprobante y conciliá el ingreso para descontarlo del saldo.'); }
  };
  return <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-surface p-4">
    <h3 className="font-semibold">Registrar pago de comisión</h3>
    <p className="text-xs text-text-secondary">Admite pagos parciales. Registrar el pago no confirma que IdentifiKte lo haya recibido.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Importe<input className={control} inputMode="decimal" required maxLength={20} value={form.amount} onChange={event => set('amount', event.target.value)} /></label>
      <label className="text-sm">Moneda<select className={control} value={form.currency} onChange={event => set('currency', event.target.value)}>{['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP'].map(currency => <option key={currency}>{currency}</option>)}</select></label>
      <label className="text-sm">Medio<select className={control} value={form.method} onChange={event => set('method', event.target.value)}><option value="bank_transfer">Transferencia</option><option value="cash">Efectivo</option></select></label>
      <label className="text-sm">Fecha del pago<input className={control} type="datetime-local" required value={form.paidAt} onChange={event => set('paidAt', event.target.value)} /></label>
    </div>
    <label className="block text-sm">Referencia bancaria o número de recibo<input className={control} required maxLength={120} value={form.reference} onChange={event => set('reference', event.target.value)} /></label>
    <label className="block text-sm">Observaciones<textarea className={control} maxLength={1000} value={form.note} onChange={event => set('note', event.target.value)} /></label>
    {notice && <p role="status" className="text-sm text-brand-primary">{notice}</p>}
    <button disabled={busy} className="rounded-lg bg-brand-primary px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{busy ? 'Guardando…' : 'Registrar pago informado'}</button>
  </form>;
}
