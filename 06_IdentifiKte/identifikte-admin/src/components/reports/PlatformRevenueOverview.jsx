import { CircleDollarSign, WalletCards, Clock3 } from 'lucide-react';

const unavailable = { current: null, previous: null, currentByCurrency: [], source: 'El detalle de comisiones todavía no está disponible.' };

export default function PlatformRevenueOverview({ data, MetricCard }) {
  const commissions = data.commissions;
  const estimatedCount = commissions?.earned?.estimatedCount || 0;
  return (
    <section aria-labelledby="owner-revenue-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 id="owner-revenue-title" className="text-lg font-bold text-text-primary">Ingresos y comisiones de IdentifiKte</h2>
          <p className="mt-1 text-xs text-text-secondary">Ventas pagadas por Mercado Pago, transferencia, efectivo y otros medios, separadas por moneda.</p></div>
        <div className="flex flex-wrap items-center gap-3"><a href="/superadmin/finance/commissions" className="rounded-lg border border-brand-primary px-3 py-2 text-xs font-semibold text-brand-primary">Gestionar pagos de comisiones</a><span className="rounded-full border border-brand-primary/20 bg-brand-primary/10 px-3 py-1 text-xs font-semibold text-brand-primary">Vista global</span></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={CircleDollarSign} label="Suscripciones SaaS · MRR verificable" metric={data.metrics.mrr} />
        <MetricCard icon={WalletCards} label="Comisiones generadas · todos los medios" metric={commissions?.earned || unavailable} color="cyan" />
        <MetricCard icon={WalletCards} label="Comisiones cobradas por IdentifiKte" metric={commissions?.collected || data.metrics.commissionsCollected} color="emerald" />
        <MetricCard icon={Clock3} label="Comisiones por cobrar a organizaciones" metric={commissions?.accountReceivable || commissions?.receivable || unavailable} color="amber" />
      </div>
      <p className="text-xs leading-5 text-text-muted">El pago de una entrada al organizador genera la comisión, pero no confirma que IdentifiKte ya la haya cobrado. El MRR es una tasa mensual de suscripciones vigentes; no se suma como un cobro del período. No se descuentan gastos ni impuestos.</p>
      {commissions?.accountReceivable && <p className="text-xs text-text-secondary">El saldo por cobrar es acumulado y excluye estimaciones históricas. Los cobros incluyen pagos manuales conciliados; los informados sin verificar no se descuentan.</p>}
      {commissions?.accountReceivable?.unresolvedCount > 0 && <p role="status" className="text-xs text-amber-400">Hay importes de comisión sin resolver. El saldo total de esas monedas queda a consultar.</p>}
      {estimatedCount > 0 && <p role="status" className="text-xs text-amber-400">Hay {estimatedCount} ventas históricas con comisión estimada según su porcentaje guardado o el plan vigente. Requieren revisión antes de liquidarse; sus pagos originales no se modificaron.</p>}
    </section>
  );
}
