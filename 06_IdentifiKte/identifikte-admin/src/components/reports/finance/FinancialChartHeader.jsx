import { ChevronDown } from 'lucide-react';
export default function FinancialChartHeader({
  title,
  subtitle,
  hideControls,
  chartRange,
  setChartRange,
  dailyItems,
  renderLegend,
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4">
      <div>
        <h2 className="text-base font-semibold text-text-primary">{title}</h2>
        <p className="text-xs text-text-secondary mt-1">{subtitle}</p>
      </div>
      <div className="flex flex-col md:items-end gap-3 shrink-0">
        {!hideControls && (
          <label className="relative block">
            <span className="sr-only">Vista y período del gráfico</span>
            <select
              value={chartRange}
              onChange={(event) => setChartRange(event.target.value)}
              className="report-select min-h-11 appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-10 text-sm font-medium text-text-primary outline-none transition-colors hover:border-border-strong focus:border-brand-primary"
            >
              <option value="monthly-6">Mensual · últimos 6 meses</option>
              <option value="monthly-12">Mensual · últimos 12 meses</option>
              <option value="monthly-all">Mensual · histórico</option>
              {dailyItems.length > 0 && (
                <>
                  <option value="daily-1">Diario · últimos 30 días</option>
                  <option value="daily-3">Diario · últimos 90 días</option>
                  <option value="daily-all">Diario · histórico</option>
                </>
              )}
            </select>
            <ChevronDown
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary"
              aria-hidden="true"
            />
          </label>
        )}
        <div className="hidden md:block">{renderLegend()}</div>
      </div>
    </div>
  );
}
