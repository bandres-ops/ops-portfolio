import { useState } from 'react';
import { useCommissionPayments } from '../../hooks/useCommissionPayments';
import CommissionBalances from './CommissionBalances';
import CommissionPaymentForm from './CommissionPaymentForm';
import CommissionPaymentList from './CommissionPaymentList';
import CommissionDecisionDialog from './CommissionDecisionDialog';

export default function CommissionAccount({ organizationId, superadmin = false }) {
  const account = useCommissionPayments(organizationId, superadmin);
  const [decision, setDecision] = useState(null);
  const decide = async (input) => {
    const result = await account.decide(decision.payment.id, decision.action, input);
    if (result) setDecision(null);
  };
  return <div className="space-y-5" aria-busy={account.loading || account.busy}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{account.data?.organization?.name || 'Cuenta de comisiones'}</h2><button disabled={account.loading || account.busy} onClick={account.reload} className="text-sm text-brand-primary underline">Actualizar cuenta</button></div>
    <p className="text-sm text-text-secondary">Saldo acumulado por moneda. Los pagos informados se descuentan únicamente después de verificar y conciliar su ingreso a IdentifiKte.</p>
    {account.error && <p role="alert" className="rounded border border-danger/30 p-3 text-sm text-danger">{account.error}</p>}
    {account.loading && <p role="status">Cargando cuenta…</p>}
    {account.data && <>
      <CommissionBalances balances={account.data.balances} />
      {superadmin && <CommissionPaymentForm create={account.create} busy={account.busy} />}
      <CommissionPaymentList payments={account.data.payments} superadmin={superadmin} busy={account.busy}
        upload={account.upload} receipt={account.receipt} history={account.history} onDecision={(payment, action) => setDecision({ payment, action })} />
      <nav aria-label="Páginas de pagos" className="flex items-center gap-4 text-sm"><button disabled={account.page === 1 || account.loading || account.busy} onClick={() => account.setPage(page => page - 1)}>Anterior</button><span>Página {account.page}</span><button disabled={!account.data.hasMore || account.loading || account.busy} onClick={() => account.setPage(page => page + 1)}>Siguiente</button></nav>
    </>}
    {decision && <CommissionDecisionDialog key={`${decision.payment.id}-${decision.action}`} payment={decision.payment} action={decision.action} busy={account.busy} error={account.error} onClose={() => setDecision(null)} onSubmit={decide} />}
  </div>;
}
