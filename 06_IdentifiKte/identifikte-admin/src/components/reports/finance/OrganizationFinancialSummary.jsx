import { buildOrganizationMetricCards } from './organizationMetricCards.js';
import { buildOrganizationNotices } from './organizationNotices.js';
import { deriveOrganizationSummaryMetrics } from './financialSummaryMetrics.js';

import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { Bell } from 'lucide-react';
import { GlobalEventsTable } from '../../ui/GlobalEventsTable';
export default function OrganizationFinancialSummary({
  report,
  activeEventCount,
  collectionRate,
  onCompare,
}) {
  const { paidEntries, pendingCollection, pendingEntries, refundedEntries, currency, hasPendingCollection } =
    deriveOrganizationSummaryMetrics({ report });
  const { organizationNotices } = buildOrganizationNotices({
    hasPendingCollection,
    pendingEntries,
    pendingCollection,
    currency,
    report,
    activeEventCount,
    refundedEntries,
  });

  const { metrics } = buildOrganizationMetricCards({
    report,
    currency,
    paidEntries,
    collectionRate,
    activeEventCount,
  });

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores principales">
        {metrics.map(({ label, value, detail, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
              <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-text-secondary">{label}</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p>
              {detail && <p className="mt-2 text-xs text-text-secondary">{detail}</p>}
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.95fr)]">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 md:p-6">
          <MonthlyBars
            items={report?.monthly || []}
            dailyItems={report?.daily || []}
            addonsTotal={report?.addons?.income || 0}
            currency={currency}
            title="Recaudación acumulada"
            subtitle="Cobros confirmados y adicionales de todos tus eventos."
          />
        </div>

        <aside
          className="rounded-xl border border-border bg-surface p-5 md:p-6"
          aria-labelledby="organization-attention-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary">
              <Bell size={21} aria-hidden="true" />
            </span>
            <div>
              <h2 id="organization-attention-title" className="text-lg font-semibold text-text-primary">
                Atención de la organización
              </h2>
              <p className="text-sm text-text-secondary">Resumen de las operaciones y cobros globales.</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {organizationNotices.map(({ icon: Icon, tone, title, detail }) => (
              <div key={title} className="rounded-xl border border-border-subtle bg-background/60 p-4">
                <div className="flex gap-3">
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-text-primary">{title}</p>
                    <p className="mt-1 text-sm text-text-secondary">{detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </section>

      <GlobalEventsTable events={report?.events || []} currency={currency} onCompare={onCompare} />
    </div>
  );
}
