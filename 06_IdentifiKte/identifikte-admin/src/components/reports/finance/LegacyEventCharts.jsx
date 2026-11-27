import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { MetricBars } from '../FinancialReportCharts.jsx';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
export default function LegacyEventCharts({ isEventView, categoryCards, monthlyCards, report }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
      {/* Chart (takes 2 or 3 columns depending on categories) */}
      <section
        className={`${
          !isEventView || categoryCards.length === 0 ? 'lg:col-span-3' : 'lg:col-span-2'
        } border-y border-border-subtle bg-surface/20 px-1 py-7 md:px-3`}
      >
        <MonthlyBars
          items={monthlyCards}
          dailyItems={report?.daily || []}
          addonsTotal={report?.addons?.income || 0}
          currency={report?.summary?.currency}
          title={isEventView ? 'Evolución del saldo neto del evento' : 'Evolución del saldo neto consolidado'}
          subtitle={
            isEventView
              ? 'Cobros acumulados, menos reembolsos, a lo largo del tiempo.'
              : 'Cobros acumulados, menos reembolsos, de todos tus eventos.'
          }
        />
      </section>

      {/* Categories Breakdown */}
      {isEventView && categoryCards.length > 0 && (
        <div className="bg-surface border border-border rounded-xl p-6 flex flex-col">
          <div className="mb-6">
            <h2 className="text-base font-semibold text-text-primary">Ingresos por categoría</h2>
            <p className="text-xs text-text-secondary mt-1">
              Comparativa de facturación por tipo de entrada.
            </p>
          </div>
          <div className="flex-1">
            <MetricBars
              items={categoryCards}
              labelKey="ticketCategory"
              valueKey="income"
              noteKey="averagePrice"
              noteFormatter={(value) => `Promedio ${formatMoney(value, report?.summary?.currency, 2)}`}
              colorClass="bg-brand-primary"
              currency={report?.summary?.currency}
            />
          </div>
        </div>
      )}
    </div>
  );
}
