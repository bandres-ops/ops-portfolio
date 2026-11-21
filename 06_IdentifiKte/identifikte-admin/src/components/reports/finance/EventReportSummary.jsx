import { deriveEventSummaryMetrics } from './financialSummaryMetrics.js';
import { Wallet } from 'lucide-react';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { CheckCircle2 } from 'lucide-react';
import { UsersRound } from 'lucide-react';
import { RotateCcw } from 'lucide-react';
import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { Ticket } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { Bell } from 'lucide-react';
export default function EventReportSummary({ report, collectionRate }) {
  const { summary, currency, paidEntries, checkIns, pendingEntries, refundedEntries, hasPendingCollection } =
    deriveEventSummaryMetrics({ report });
  const collectionNotice = hasPendingCollection
    ? {
        icon: Wallet,
        tone: 'bg-warning/10 text-warning',
        title: 'Cobros pendientes del evento',
        detail: `${formatCount(summary.ticketsPending)} entradas esperan cobro.`,
      }
    : {
        icon: CheckCircle2,
        tone: 'bg-brand-primary/10 text-brand-primary',
        title: 'Cobranza al día',
        detail: 'No hay cobros pendientes en este evento.',
      };
  const attendanceNotice =
    paidEntries === 0
      ? {
          icon: UsersRound,
          tone: 'bg-info/10 text-info',
          title: 'Aún no hay asistentes para registrar',
          detail: 'Cuando haya inscripciones pagadas, los check-ins se verán acá.',
        }
      : pendingEntries > 0
      ? {
          icon: UsersRound,
          tone: 'bg-info/10 text-info',
          title: 'Faltan check-ins por registrar',
          detail: `${formatCount(pendingEntries)} personas todavía no ingresaron al evento.`,
        }
      : {
          icon: CheckCircle2,
          tone: 'bg-brand-primary/10 text-brand-primary',
          title: 'Todos los asistentes ingresaron',
          detail: `${formatCount(checkIns)} check-ins registrados en este evento.`,
        };
  const refundNotice =
    refundedEntries > 0
      ? {
          icon: RotateCcw,
          tone: 'bg-danger/10 text-danger',
          title: 'Cancelaciones o reembolsos',
          detail: `${formatCount(refundedEntries)} entradas fueron reembolsadas o canceladas.`,
        }
      : null;
  const notices = [collectionNotice, attendanceNotice, refundNotice].filter(Boolean);
  const metrics = [
    {
      label: 'Recaudación neta',
      value: formatCurrencyBreakdown(summary.totalIncome, currency, summary.totalsByCurrency, 'totalIncome'),
      icon: DollarSign,
    },
    {
      label: 'Entradas pagadas',
      value: formatCount(paidEntries),
      icon: Ticket,
    },
    {
      label: 'Cobranza',
      value: `${collectionRate.toLocaleString('es-AR')}%`,
      icon: TrendingUp,
    },
    { label: 'Inscripciones con check-in', value: formatCount(checkIns), icon: CheckCircle2 },
  ];
  return (
    <div className="space-y-5">
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicadores principales del evento"
      >
        {metrics.map(({ label, value, icon: Icon }) => (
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
            subtitle="Cobros confirmados y adicionales de este evento."
          />
        </div>
        <aside
          className="rounded-xl border border-border bg-surface p-5 md:p-6"
          aria-labelledby="event-attention-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary">
              <Bell size={21} aria-hidden="true" />
            </span>
            <div>
              <h2 id="event-attention-title" className="text-lg font-semibold text-text-primary">
                Atención del evento
              </h2>
              <p className="text-sm text-text-secondary">Cambios y tareas de esta operación.</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {notices.map(({ icon: Icon, tone, title, detail }) => (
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
    </div>
  );
}
