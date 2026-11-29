import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
export default function CommissionDecisionDialog({ payment, action, busy, error, onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  const [verified, setVerified] = useState(false);
  const [allowCredit, setAllowCredit] = useState(false);
  const confirm = action === 'confirm';
  const title = confirm ? 'Conciliar ingreso de comisión' : action === 'reject' ? 'Rechazar pago informado' : 'Anular registro conciliado';
  return <Dialog isOpen onClose={() => { if (!busy) onClose(); }} title={title}>
    {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
    <p className="text-sm text-text-secondary">Referencia: {payment.reference}</p>
    {confirm ? <div className="mt-4 space-y-3 text-sm">
      <label className="flex gap-2"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} />Verifiqué que IdentifiKte recibió este importe y revisé el comprobante.</label>
      <label className="flex gap-2"><input type="checkbox" checked={allowCredit} onChange={event => setAllowCredit(event.target.checked)} />Si supera el saldo registrado, autorizo que el excedente quede como saldo a favor.</label>
    </div> : <p className="mt-3 text-sm text-amber-500">Se conservará el historial. Esta acción corrige el registro y no devuelve dinero por banco ni en efectivo.</p>}
    <label className="mt-4 block text-sm">{confirm ? 'Observación (opcional)' : 'Motivo obligatorio'}<textarea className="mt-1 w-full rounded border border-border bg-background p-2" required={!confirm} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} /></label>
    <button disabled={busy || (confirm ? !verified : !reason.trim())} onClick={() => onSubmit({ reason, allowCredit })}
      className="mt-4 rounded-lg bg-brand-primary px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{busy ? 'Guardando…' : 'Confirmar operación'}</button>
  </Dialog>;
}
