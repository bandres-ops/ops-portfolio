import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import { commissionMoney } from './CommissionBalances';
const labels = { reported: 'Informado · sin conciliar', confirmed: 'Conciliado', rejected: 'Rechazado', reversed: 'Anulado' };
const actions = { reported: 'Registrado', receipt_attached: 'Comprobante adjunto', confirmed: 'Conciliado', rejected: 'Rechazado', reversed: 'Anulado' };
export default function CommissionPaymentList({ payments, superadmin, busy, upload, receipt, history, onDecision }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const show = async (payment, type) => {
    setError('');
    try { setDetail({ type, data: await (type === 'receipt' ? receipt(payment.id) : history(payment.id)) }); }
    catch { setError('No se pudo abrir el comprobante o historial. Intentá nuevamente.'); }
  };
  return <section className="space-y-3"><h3 className="font-semibold">Historial de pagos de comisión</h3>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {!payments.length && <p className="text-sm text-text-secondary">Sin pagos en esta página.</p>}
    {payments.map(payment => <article key={payment.id} className="rounded-xl border border-border p-4 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>{commissionMoney(payment.amount, payment.currency)}</strong><span>{labels[payment.status]}</span></div>
      <p className="mt-1 text-text-secondary">{payment.method === 'cash' ? 'Efectivo' : 'Transferencia'} · {payment.reference} · {new Date(payment.paid_at).toLocaleString('es-AR')}</p>
      {payment.note && <p className="mt-2">{payment.note}</p>}
      {payment.decision_reason && <p className="mt-2">Motivo / observación: {payment.decision_reason}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {payment.hasReceipt ? <button type="button" onClick={() => show(payment, 'receipt')} className="text-brand-primary underline">Ver comprobante</button>
          : superadmin && payment.status === 'reported' ? <label className="text-brand-primary">Adjuntar comprobante<input aria-label={`Comprobante ${payment.reference}`} disabled={busy} className="mt-1 block max-w-full text-xs" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={event => { const file = event.target.files[0]; if (file) void upload(payment.id, file); event.target.value = ''; }} /></label> : <span>Sin comprobante</span>}
        <button type="button" onClick={() => show(payment, 'history')} className="underline">Ver historial</button>
        {superadmin && payment.status === 'reported' && <><button disabled={busy || !payment.hasReceipt} onClick={() => onDecision(payment, 'confirm')} className="rounded bg-brand-primary px-3 py-2 font-semibold text-slate-950 disabled:opacity-50">Conciliar ingreso</button><button disabled={busy} onClick={() => onDecision(payment, 'reject')} className="underline">Rechazar</button></>}
        {superadmin && payment.status === 'confirmed' && <button disabled={busy} onClick={() => onDecision(payment, 'reverse')} className="text-amber-500 underline">Anular registro</button>}
      </div>
    </article>)}
    {detail && <Dialog isOpen onClose={() => setDetail(null)} title={detail.type === 'receipt' ? 'Comprobante privado' : 'Historial del pago'}>
      {detail.type === 'receipt' ? <a href={detail.data} target="_blank" rel="noopener noreferrer" className="text-brand-primary underline">Abrir comprobante · enlace temporal</a>
        : <ol className="space-y-3 text-sm">{detail.data.map((item, index) => <li key={`${item.occurred_at}-${index}`}><strong>{actions[item.action] || item.action}</strong> · {new Date(item.occurred_at).toLocaleString('es-AR')}<p className="text-text-secondary">{item.metadata.actorName ? `Por: ${item.metadata.actorName}` : ''} {item.metadata.reason || ''}</p></li>)}</ol>}
    </Dialog>}
  </section>;
}
