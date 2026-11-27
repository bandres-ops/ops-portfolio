import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { OrganizationSalesTrend } from '../FinancialReportCharts.jsx';
import { formatCount } from '../../../utils/financialReportFormatting.js';
export default function LegacyOrganizationSalesSection({ financeCards, report, sources, totalSources }) {
  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores financieros">
        {financeCards.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
              <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm text-text-secondary">{label}</p>
              <p className="mt-1 text-2xl font-bold tracking-[-0.03em] text-text-primary">{value}</p>
            </div>
          </div>
        ))}
      </section>
      <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
        <MonthlyBars
          items={report.monthly || []}
          dailyItems={report.daily || []}
          currency={report.summary?.currency}
          title="Ingresos y adicionales"
          subtitle="Recaudación confirmada, cobros pendientes y adicionales por período."
        />
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.8fr)]">
        <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-text-primary">Tendencia de ventas e ingresos</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Compará volumen de entradas e ingresos a lo largo del tiempo.
            </p>
          </div>
          <OrganizationSalesTrend items={report.monthly || []} currency={report.summary?.currency} />
        </section>
        <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-text-primary">Composición de cobros</h2>
            <p className="mt-1 text-sm text-text-secondary">Distribución de entradas según su origen.</p>
          </div>
          <div className="space-y-4">
            {sources.map(([label, value]) => {
              const count = Number(value || 0);
              const percentage = totalSources > 0 ? Math.round((count / totalSources) * 100) : 0;
              return (
                <div key={label} className={count ? '' : 'opacity-45'}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="truncate text-sm text-text-secondary">{label}</span>
                    <span className="whitespace-nowrap text-xs font-semibold text-text-primary">
                      {formatCount(count)} · {percentage}%
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-background"
                    role="progressbar"
                    aria-label={`${label}: ${percentage}%`}
                    aria-valuenow={percentage}
                    aria-valuemin="0"
                    aria-valuemax="100"
                  >
                    <div
                      className="h-full rounded-full bg-brand-primary transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
