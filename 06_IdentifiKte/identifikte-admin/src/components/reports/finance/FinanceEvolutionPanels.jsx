import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { CollectionRateRing } from '../FinancialReportCharts.jsx';
export default function FinanceEvolutionPanels({
  report,
  currency,
  chartRange,
  setChartRange,
  eventView,
  sources,
  totalSources,
  collectionRate,
  collectionBase,
}) {
  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
      <div className="rounded-xl border border-border bg-surface p-5 md:p-6">
        <MonthlyBars
          items={report?.monthly || []}
          dailyItems={report?.daily || []}
          addonsTotal={report?.addons?.income || 0}
          currency={currency}
          chartRange={chartRange}
          onChartRangeChange={setChartRange}
          hideControls
          title="Ingresos y adicionales"
          subtitle={
            eventView
              ? 'Recaudación acumulada y adicionales cobrados en este evento.'
              : 'Recaudación acumulada y adicionales cobrados en el período.'
          }
        />
      </div>
      <aside className="rounded-xl border border-border bg-surface p-5 md:p-6">
        <h2 className="text-lg font-semibold text-text-primary">Composición de cobros</h2>
        <div className="mt-6 space-y-5">
          {sources.map(([label, value]) => {
            const count = Number(value || 0);
            const percentage = totalSources ? Math.round((count / totalSources) * 100) : 0;
            return (
              <div key={label}>
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-text-secondary">{label}</span>
                  <span className="font-semibold text-text-primary">{percentage}%</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-input-background">
                  <div
                    className="h-full rounded-full bg-brand-primary"
                    style={{ width: String(percentage) + '%' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-7 flex items-center gap-4 rounded-xl border border-border-subtle bg-background/60 p-4">
          <CollectionRateRing rate={collectionRate} />
          <div>
            <p className="text-xl font-bold text-brand-primary">
              {collectionBase > 0
                ? collectionRate.toLocaleString('es-AR', {
                    maximumFractionDigits: 1,
                  }) + '% de cobranza'
                : 'Sin cobranza registrada'}
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {eventView ? 'Del total generado en este evento.' : 'Del total generado en tus eventos.'}
            </p>
          </div>
        </div>
      </aside>
    </section>
  );
}
