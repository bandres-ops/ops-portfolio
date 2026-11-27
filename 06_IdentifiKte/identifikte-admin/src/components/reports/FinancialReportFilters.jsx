import { CalendarDays, Ticket } from 'lucide-react';
import { ReportSelect } from '../ui/ReportSelect';
import { reportTabs } from './financialReportOptions.js';

export default function FinancialReportFilters({ tabs = reportTabs, activeTab, onChange }) {
  return (
    <nav
      className="mb-8 flex gap-5 overflow-x-auto border-b border-border-subtle"
      aria-label="Secciones de reportes"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`shrink-0 border-b-2 px-1 pb-3 pt-1 text-sm font-semibold transition-colors ${
            activeTab === tab.id
              ? 'border-brand-primary text-text-primary'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

export function FinancialPeriodFilters({
  report,
  eventView,
  chartRange,
  setChartRange,
  selectedEventId,
  setSelectedEventId,
}) {
  const isDaily = chartRange.startsWith('daily');
  const changeGranularity = (nextDaily) => {
    if (nextDaily === isDaily) return;
    const period = chartRange.split('-')[1] || '12';
    if (nextDaily) setChartRange(period === 'all' ? 'daily-all' : 'daily-3');
    else setChartRange(period === 'all' ? 'monthly-all' : 'monthly-12');
  };
  return (
    <section className="grid gap-2 md:grid-cols-[minmax(16rem,26rem)_minmax(17rem,27rem)_1fr] md:gap-2">
      <ReportSelect
        label="Período financiero"
        icon={CalendarDays}
        value={chartRange}
        onChange={setChartRange}
        options={[
          { value: 'monthly-6', label: 'Últimos 6 meses' },
          { value: 'monthly-12', label: 'Últimos 12 meses' },
          { value: 'monthly-all', label: 'Histórico completo' },
          { value: 'daily-1', label: 'Últimos 30 días' },
          { value: 'daily-3', label: 'Últimos 90 días' },
          { value: 'daily-all', label: 'Diario histórico' },
        ]}
      />
      {eventView ? (
        <div className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text-primary">
          <Ticket size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="truncate">{report?.events?.[0]?.eventName || 'Evento actual'}</span>
        </div>
      ) : (
        <ReportSelect
          label="Filtrar por evento"
          icon={Ticket}
          value={selectedEventId}
          onChange={setSelectedEventId}
          options={[
            { value: '', label: 'Todos los eventos' },
            ...(report?.events || []).map((event) => ({
              value: event.eventId,
              label: event.eventName,
            })),
          ]}
        />
      )}
      <div className="flex w-full rounded-xl border border-border bg-surface p-1 md:w-44 md:justify-self-end">
        <button
          type="button"
          onClick={() => changeGranularity(false)}
          aria-pressed={!isDaily}
          className={
            'min-h-9 flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ' +
            (!isDaily
              ? 'bg-brand-primary/10 text-brand-primary'
              : 'text-text-secondary hover:text-text-primary')
          }
        >
          Mensual
        </button>
        <button
          type="button"
          onClick={() => changeGranularity(true)}
          aria-pressed={isDaily}
          className={
            'min-h-9 flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ' +
            (isDaily
              ? 'bg-brand-primary/10 text-brand-primary'
              : 'text-text-secondary hover:text-text-primary')
          }
        >
          Diario
        </button>
      </div>
    </section>
  );
}
