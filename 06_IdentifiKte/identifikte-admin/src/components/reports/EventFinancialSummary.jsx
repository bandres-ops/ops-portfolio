import { useMemo } from 'react';

import {
  Bell,
  CheckCircle2,
  DollarSign,
  PlusCircle,
  ReceiptText,
  RotateCcw,
  Ticket,
  TrendingUp,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { StatStrip } from '../ui/StatStrip';
import { MonthlyBars, MetricBars } from './FinancialReportCharts.jsx';
import { formatCount, formatCurrencyBreakdown, formatMoney } from '../../utils/financialReportFormatting.js';

function BasicEventReportSection({ tab, report, stats }) {
  if (tab === 'sales') {
    return (
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface p-6">
            <MonthlyBars
              items={report.monthly || []}
              dailyItems={report.daily || []}
              currency={report.summary?.currency}
              title="Evolución de ventas"
              subtitle="Ingresos cobrados y pendientes del evento."
            />
          </section>
          <section className="rounded-xl border border-border bg-surface p-6">
            <h2 className="mb-4 text-base font-semibold text-text-primary">Origen de entradas</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Transferencias</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.bankTransferTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Manual</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.manualTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Cortesías</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.complimentaryTickets)}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <StatStrip
        items={[
          {
            label: 'Entradas emitidas',
            value: stats?.paid ?? 0,
            meta: 'Ventas, manuales y cortesías válidas',
            icon: Ticket,
            color: 'default',
          },
          {
            label: 'Con check-in',
            value: stats?.checked_in ?? 0,
            meta: 'Check-in confirmado',
            icon: ReceiptText,
            color: 'info',
          },
          {
            label: 'Pendientes de ingreso',
            value: stats?.pending_checkin ?? 0,
            meta: 'Emitidas que aún no ingresaron',
            icon: Wallet,
            color: 'warning',
          },
        ]}
      />
      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold text-text-primary">Estado de asistencia</h2>
        <p className="mt-1 text-sm text-text-secondary">
          La información básica de ingreso permanece disponible para todos los planes.
        </p>
      </section>
    </section>
  );
}
function EventReportSummary({ report, collectionRate }) {
  const summary = report?.summary || {};
  const currency = summary.currency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const checkIns = Number(summary.checkIns || 0);
  const pendingEntries = Math.max(paidEntries - checkIns, 0);
  const pendingCollection = Number(summary.pendingCollection || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const hasPendingCollection = pendingCollection > 0 || Number(summary.ticketsPending || 0) > 0;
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
export default function EventFinancialSummary({ report, collectionRate }) {
  const isEventView = true;
  const categoryCards = useMemo(() => (report?.ticketCategories || []).slice(0, 8), [report]);
  const monthlyCards = report?.monthly || [];
  return (
    <>
      <EventReportSummary report={report} collectionRate={collectionRate} />
      <div className="hidden" aria-hidden="true">
        {/* ── Stat Strips ── */}
        <div className="mb-8 space-y-6">
          <section aria-labelledby="real-metrics-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2
                  id="real-metrics-title"
                  className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
                >
                  REAL
                </h2>
                <p className="mt-1 text-xs text-text-muted">Movimientos confirmados en entradas pagadas.</p>
              </div>
            </div>
            <StatStrip
              compact
              items={[
                {
                  label: 'Recaudación confirmada',
                  value: formatMoney(report.summary.totalIncome, report.summary.currency),
                  meta: 'Valor base de entradas pagadas',
                  icon: DollarSign,
                  color: 'success',
                  title: 'Valor base después de descuentos/add-ons y antes de la comisión de IdentifiKTe.',
                },
                {
                  label: 'Entradas pagadas',
                  value: formatCount(report.summary.ticketsPaid ?? report.summary.ticketsSold),
                  meta: 'Incluye ventas, manuales y cortesías',
                  icon: Ticket,
                  color: 'success',
                },
                {
                  label: 'Ticket promedio cobrado',
                  value: formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2),
                  meta: 'Total cobrado al comprador por entrada',
                  icon: ReceiptText,
                  color: 'default',
                },
              ]}
            />
          </section>
          <section aria-labelledby="projection-metrics-title">
            <div className="mb-3">
              <h2
                id="projection-metrics-title"
                className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
              >
                PROYECCIÓN
              </h2>
              <p className="mt-1 text-xs text-text-muted">
                Estimaciones basadas en capacidad, precio configurado y adicionales.
              </p>
            </div>
            <StatStrip
              compact
              items={[
                {
                  label: 'Proyección a capacidad',
                  value: formatMoney(report.summary.projectedRevenue || 0, report.summary.currency),
                  meta: 'Capacidad × precio base',
                  icon: TrendingUp,
                  color: 'metric',
                },
                {
                  label: 'Pendientes de cobro',
                  value: formatMoney(report.summary.pendingCollection, report.summary.currency),
                  meta: `${formatCount(report.summary.ticketsPending)} entradas en espera`,
                  icon: Wallet,
                  color: 'warning',
                },
                {
                  label: 'Adicionales proyectados',
                  value: formatMoney(report.addons?.projected || 0, report.summary.currency),
                  meta: `Cobrados: ${formatMoney(report.addons?.income || 0, report.summary.currency)}`,
                  icon: PlusCircle,
                  color: 'info',
                },
              ]}
            />
          </section>
        </div>
        <div className="hidden">
          <StatStrip
            items={[
              {
                label: 'Recaudación actual',
                value: formatMoney(report.summary.totalIncome, report.summary.currency),
                meta: report.summary.feePercent
                  ? `Neto: ${formatMoney(
                      report.summary.totalIncome * (1 - report.summary.feePercent / 100),
                      report.summary.currency
                    )}`
                  : null,
                icon: DollarSign,
                color: 'success',
              },
              {
                label: 'Ingreso proyectado',
                value: formatMoney(
                  (report.summary.projectedRevenue || 0) + (report.addons?.projected || 0),
                  report.summary.currency
                ),
                meta: `Base + Adicionales`,
                icon: TrendingUp,
                color: 'metric',
              },
              {
                label: 'Ingresos por adicionales',
                value: formatMoney(report.addons?.income || 0, report.summary.currency),
                meta: `Proyectado: ${formatMoney(report.addons?.projected || 0, report.summary.currency)}`,
                icon: PlusCircle,
                color: 'info',
              },
            ]}
          />
          <StatStrip
            items={[
              {
                label: 'Pendientes de cobro',
                value: formatMoney(report.summary.pendingCollection, report.summary.currency),
                meta: `${formatCount(report.summary.ticketsPending)} inscripciones en espera`,
                icon: Wallet,
                color: 'warning',
              },
              {
                label: 'Inscripciones pagadas',
                value: formatCount(report.summary.ticketsSold),
                meta: 'Con comprobante de pago',
                icon: Ticket,
                color: 'success',
              },
              {
                label: 'Ticket Promedio',
                value: formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2),
                meta: 'Gasto promedio por persona',
                icon: ReceiptText,
                color: 'default',
              },
            ]}
          />
        </div>

        {/* ── Main Layout ── */}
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
              title={
                isEventView ? 'Evolución del saldo neto del evento' : 'Evolución del saldo neto consolidado'
              }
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

        {/* ── Addons Table ── */}
        {isEventView && report.addons?.details?.length > 0 && (
          <div className="bg-surface border border-border rounded-xl overflow-hidden mb-8 flex flex-col">
            <div className="p-5 border-b border-border-subtle bg-surface-elevated">
              <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                <PlusCircle size={18} className="text-text-muted" />
                Estado de Adicionales
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-background border-b border-border">
                  <tr>
                    <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                      Opción Extra
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                      Disponibilidad
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                      Recaudado
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider hidden sm:table-cell">
                      Proyección Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {report.addons.details.map((addon, i) => {
                    const hasLimit = addon.limit != null;
                    const percentage =
                      hasLimit && addon.limit > 0
                        ? Math.min(100, Math.round((addon.consumed / addon.limit) * 100))
                        : 0;

                    return (
                      <tr key={i} className="hover:bg-surface-hover transition-colors">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-text-primary mb-1">{addon.name}</div>
                          <span className="text-[11px] font-medium text-text-muted">
                            {formatMoney(addon.price, report?.summary?.currency)} c/u
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {hasLimit ? (
                            <div className="w-full max-w-[200px]">
                              <div className="flex justify-between text-xs mb-1.5">
                                <span className="font-semibold text-text-primary">
                                  {addon.consumed} vendidos
                                </span>
                                <span className="text-text-muted">de {addon.limit}</span>
                              </div>
                              <div className="w-full bg-input-background rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    percentage >= 100
                                      ? 'bg-danger'
                                      : percentage >= 80
                                      ? 'bg-warning'
                                      : 'bg-brand-primary'
                                  }`}
                                  style={{ width: `${percentage}%` }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-sm">
                              <span className="text-text-primary font-semibold">{addon.consumed}</span>
                              <span className="text-text-secondary">vendidos</span>
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 font-bold text-success">
                          {formatMoney(addon.income, report?.summary?.currency)}
                        </td>
                        <td className="px-5 py-4 text-text-secondary hidden sm:table-cell font-medium">
                          {hasLimit ? formatMoney(addon.projected, report?.summary?.currency) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
export { BasicEventReportSection };
