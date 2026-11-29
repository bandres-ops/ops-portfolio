export const commissionMoney = (value, currency) => value == null ? 'A consultar'
  : currency === 'UNKNOWN' ? 'Moneda pendiente de revisión' : `${new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)} ${currency}`;

export default function CommissionBalances({ balances }) {
  if (!balances.length) return <p className="text-sm text-text-secondary">No hay comisiones ni pagos registrados.</p>;
  return <div className="space-y-3">{balances.map(balance => <section key={balance.currency} className="rounded-xl border border-border bg-surface p-4">
    <h3 className="font-semibold">Cuenta en {balance.currency}</h3>
    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
      {[['Comisión registrada', balance.recorded], ['Cobrado por Mercado Pago', balance.collectedProvider],
        ['Pagos manuales conciliados', balance.collectedManual], ['Saldo registrado pendiente', balance.due],
        ['Saldo a favor', balance.credit], ['Pagos informados sin conciliar', balance.reported]].map(([label, value]) =>
        <div key={label}><dt className="text-text-secondary">{label}</dt><dd className="mt-1 font-semibold">{commissionMoney(value, balance.currency)}</dd></div>)}
    </dl>
    {(balance.estimatedCount > 0 || balance.unresolvedCount > 0) && <p className="mt-3 text-sm text-amber-500">Hay {balance.estimatedCount} ventas con estimación histórica ({commissionMoney(balance.estimated, balance.currency)}) y {balance.unresolvedCount} importes por revisar. Las estimaciones no se incorporan automáticamente al saldo registrado.</p>}
  </section>)}</div>;
}
