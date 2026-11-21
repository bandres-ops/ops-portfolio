import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import PageErrorBanner from '../PageErrorBanner';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  DollarSign,
  PlusCircle,
  ReceiptText,
  RotateCcw,
  Ticket,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PageLoader } from '../ui/PageLoader';
import { EmptyState } from '../ui/EmptyState';
import { GlobalEventsTable } from '../ui/GlobalEventsTable';
import { Button } from '../ui/Button';
import { financialMovementLabel } from '../../utils/financialMovementLabels';
import { ReportSelect } from '../ui/ReportSelect';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import PostEventReportSection from './PostEventReportSection';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { formatMoney, formatCount, formatCurrencyBreakdown } from '../../utils/financialReportFormatting.js';
import { MonthlyBars, CollectionRateRing, OrganizationSalesTrend } from './FinancialReportCharts.jsx';

function OnlinePaymentReconciliation({ eventId }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    let current = true;
    api
      .get('/api/organization/billing/financial-summary', { params: eventId ? { eventId } : {} })
      .then((response) => {
        if (current) {
          setData(response.data?.data || null);
          setState('ready');
        }
      })
      .catch(() => {
        if (current) setState('error');
      });
    return () => {
      current = false;
    };
  }, [eventId]);
  const currencies = data?.currencies || [];
  return (
    <section
      className="border-y border-border-subtle py-4"
      aria-labelledby="online-finance-reconciliation-title"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="online-finance-reconciliation-title" className="text-sm font-bold text-text-primary">
          Conciliación de pagos online
        </h2>
        <span className="text-xs text-text-muted">Fuente: registros conciliados con Mercado Pago</span>
      </div>
      <p className="mt-1 max-w-3xl text-xs leading-5 text-text-muted">
        Este desglose corresponde solo a Checkout Pro. Transferencias, cobros manuales, cortesías y
        suscripciones se mantienen en sus secciones y no se suman aquí. No representa el saldo disponible en
        la cuenta del vendedor.
      </p>
      {state === 'loading' ? (
        <p role="status" className="mt-3 text-sm text-text-muted">
          Cargando conciliación online…
        </p>
      ) : state === 'error' ? (
        <p role="alert" className="mt-3 text-sm text-text-secondary">
          No se pudo cargar la conciliación de Mercado Pago. Los totales generales del informe conservan su
          fuente original.
        </p>
      ) : currencies.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">No hay pagos online registrados para este alcance.</p>
      ) : (
        <div className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">
          {currencies.map((item) => (
            <div key={item.currency} className="py-3 first:pt-2 last:pb-2">
              <p className="mb-2 text-xs font-semibold text-text-secondary">Importes en {item.currency}</p>
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Ventas brutas online aprobadas', formatMoney(item.grossConfirmed, item.currency)],
                  [
                    'Comisión solicitada a IdentifiKte',
                    formatMoney(item.platformFeeRequested, item.currency),
                  ],
                  ['Comisión confirmada por MP', formatMoney(item.platformFeeConfirmed, item.currency)],
                  [
                    'Cargo de procesamiento informado',
                    formatMoney(item.processorFeeConfirmed, item.currency),
                  ],
                  ['Neto confirmado por MP', formatMoney(item.netReceivedConfirmed, item.currency)],
                  ['Neto estimado', formatMoney(item.estimatedOrganizationNet, item.currency)],
                  ['Pagos pendientes', formatCount(item.pendingCount)],
                  [
                    'Reembolsos confirmados',
                    formatMoney(
                      data.refundsByCurrency?.find((refund) => refund.currency === item.currency)
                        ?.confirmedAmount,
                      item.currency
                    ),
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-text-muted">{label}</dt>
                    <dd className="mt-1 text-sm font-semibold text-text-primary">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[11px] text-text-muted">
                {item.netReceivedConfirmedCount || 0} pagos con neto confirmado ·{' '}
                {item.approvedCount - (item.netReceivedConfirmedCount || 0)} sin conciliación completa.
                Mercado Pago administra la disponibilidad; la fecha informada no confirma que el dinero ya
                esté disponible.
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
function OrganizationFinanceReport({ report, eventView = false, eventId }) {
  const [chartRange, setChartRange] = useState('monthly-12');
  const [selectedEventId, setSelectedEventId] = useState('');
  const summary = report?.summary || {};
  const currency = summary.currency || summary.defaultCurrency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const pendingEntries = Number(summary.ticketsPending || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const collectionBase = paidEntries + pendingEntries + refundedEntries;
  const collectionRate = collectionBase > 0 ? Number(((paidEntries / collectionBase) * 100).toFixed(1)) : 0;
  const totalSources = [
    'providerTicketsSold',
    'bankTransferTicketsSold',
    'manualTicketsSold',
    'complimentaryTickets',
  ].reduce((total, key) => total + Number(summary[key] || 0), 0);
  const sources = [
    ['Transferencia', summary.bankTransferTicketsSold],
    ['Cortesías', summary.complimentaryTickets],
    ['Mercado Pago', summary.providerTicketsSold],
    ['Manual', summary.manualTicketsSold],
  ];
  const projected = summary.projectedRevenue == null ? null : Number(summary.projectedRevenue);
  const actual = summary.totalIncome == null ? null : Number(summary.totalIncome);
  const projectionRate = projected > 0 && actual != null ? Math.round((actual / projected) * 100) : 0;
  const onlineSummaryEventId = eventView ? eventId || report?.events?.[0]?.eventId : selectedEventId;
  const sourceLabel = {
    bank_transfer: 'Transferencia',
    transfer: 'Transferencia',
    transferencia: 'Transferencia',
    provider: 'Mercado Pago',
    mercado_pago: 'Mercado Pago',
    mercadopago: 'Mercado Pago',
    manual: 'Manual',
    complimentary: 'Cortesía',
    courtesy: 'Cortesía',
    unknown: 'Sin determinar',
  };
  const financeCards = [
    {
      label: 'Recaudación neta',
      value: formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, 'totalIncome'),
      icon: DollarSign,
    },
    {
      label: 'Cobros pendientes',
      value: formatCurrencyBreakdown(
        summary.pendingCollection,
        currency,
        summary.totalsByCurrency,
        'pendingCollection'
      ),
      icon: Wallet,
    },
    {
      label: 'Adicionales cobrados',
      value: formatCurrencyBreakdown(
        report?.addons?.income,
        currency,
        report?.addons?.incomeTotalsByCurrency,
        'amount'
      ),
      icon: PlusCircle,
    },
    {
      label: 'Ticket promedio',
      value: formatCurrencyBreakdown(
        summary.averagePerRegistration,
        currency,
        summary.totalsByCurrency,
        'averagePerRegistration'
      ),
      icon: ReceiptText,
    },
  ];
  const isDaily = chartRange.startsWith('daily');
  const changeGranularity = (nextDaily) => {
    if (nextDaily === isDaily) return;
    const period = chartRange.split('-')[1] || '12';
    if (nextDaily) setChartRange(period === 'all' ? 'daily-all' : 'daily-3');
    else setChartRange(period === 'all' ? 'monthly-all' : 'monthly-12');
  };

  return (
    <div className="space-y-5">
      <OnlinePaymentReconciliation eventId={onlineSummaryEventId} />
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
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
              <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p>
            </div>
          </div>
        ))}
      </section>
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
      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <h2 className="text-lg font-semibold text-text-primary">Pendientes y movimientos recientes</h2>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-sm">
              <thead className="border-b border-border-subtle text-text-secondary">
                <tr>
                  <th className="pb-3 font-medium">Fecha</th>
                  <th className="pb-3 font-medium">Estado</th>
                  <th className="pb-3 text-right font-medium">Monto</th>
                  <th className="pb-3 text-right font-medium">Fuente</th>
                </tr>
              </thead>
              <tbody>
                {(report?.recentMovements || []).map((movement, index) => (
                  <tr
                    key={String(movement.occurredAt) + '-' + String(index)}
                    className="border-b border-border-subtle"
                  >
                    <td className="py-3 text-text-secondary">
                      {movement.occurredAt
                        ? new Intl.DateTimeFormat('es-AR', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                            .format(new Date(movement.occurredAt))
                            .replace('.', '')
                        : '—'}
                    </td>
                    <td className={'py-3 ' + (movement.amount < 0 ? 'text-danger' : 'text-brand-primary')}>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-current" />
                        {financialMovementLabel(movement.type)}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold text-text-primary">
                      {formatMoney(Math.abs(movement.amount), movement.currency || currency)}
                    </td>
                    <td className="py-3 text-right text-text-secondary">
                      {sourceLabel[movement.source] ||
                        sourceLabel[movement.provider] ||
                        movement.source ||
                        movement.provider ||
                        '—'}
                    </td>
                  </tr>
                ))}
                {!(report?.recentMovements || []).length && (
                  <tr>
                    <td colSpan="4" className="py-8 text-center text-text-secondary">
                      Todavía no hay movimientos financieros registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <h2 className="text-lg font-semibold text-text-primary">Proyección</h2>
          <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle">
            <div>
              <p className="text-sm text-text-secondary">Recaudado</p>
              <p className="mt-2 text-3xl font-bold text-text-primary">
                {formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, 'totalIncome')}
              </p>
            </div>
            <div className="pl-5">
              <p className="text-sm text-text-secondary">Proyectado</p>
              <p className="mt-2 text-3xl font-bold text-text-primary">
                {formatCurrencyBreakdown(projected, currency, summary.projectedTotalsByCurrency, 'amount')}
              </p>
            </div>
          </div>
          <div className="mt-7 h-4 overflow-hidden rounded-full bg-input-background">
            <div
              className="h-full rounded-full bg-brand-primary"
              style={{ width: String(Math.min(projectionRate, 100)) + '%' }}
            />
          </div>
          <p className="mt-3 text-sm text-text-secondary">
            {projected > 0 && !summary.mixedCurrencies && !summary.projectedMixedCurrencies
              ? String(projectionRate) + '% de la proyección alcanzada para este período.'
              : summary.mixedCurrencies || summary.projectedMixedCurrencies
              ? 'La proyección y los cobros se muestran por moneda.'
              : 'Configurá una capacidad y un precio para ver la proyección.'}
          </p>
        </aside>
      </section>
    </div>
  );
}
function BasicOrganizationReportSection({ tab, report }) {
  if (tab === 'sales') return <OrganizationFinanceReport report={report} />;
  if (tab === 'sales') {
    const sources = [
      ['Mercado Pago', report.summary?.providerTicketsSold],
      ['Transferencia', report.summary?.bankTransferTicketsSold],
      ['Manual', report.summary?.manualTicketsSold],
      ['Cortesías', report.summary?.complimentaryTickets],
    ];
    const totalSources = sources.reduce((total, [, value]) => total + Number(value || 0), 0);
    const paidEntries = Number(report.summary?.ticketsPaid ?? report.summary?.ticketsSold ?? 0);
    const pendingEntries = Number(report.summary?.ticketsPending || 0);
    const collectionRate =
      paidEntries + pendingEntries > 0
        ? Math.round((paidEntries / (paidEntries + pendingEntries)) * 1000) / 10
        : 0;
    const financeCards = [
      {
        label: 'Recaudación neta',
        value: formatCurrencyBreakdown(
          report.summary?.totalIncome,
          report.summary?.currency,
          report.summary?.totalsByCurrency,
          'totalIncome'
        ),
        icon: DollarSign,
      },
      {
        label: 'Cobros pendientes',
        value: formatCurrencyBreakdown(
          report.summary?.pendingCollection,
          report.summary?.currency,
          report.summary?.totalsByCurrency,
          'pendingCollection'
        ),
        icon: Wallet,
      },
      {
        label: 'Adicionales cobrados',
        value: formatCurrencyBreakdown(
          report.addons?.income,
          report.summary?.currency,
          report.addons?.incomeTotalsByCurrency,
          'amount'
        ),
        icon: PlusCircle,
      },
      {
        label: 'Cobranza',
        value: `${collectionRate.toLocaleString('es-AR')}%`,
        icon: TrendingUp,
      },
    ];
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

  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <h2 className="mb-1 text-base font-semibold text-text-primary">Asistencia básica</h2>
      <p className="mb-5 text-xs text-text-secondary">Datos agregados disponibles para todos los planes.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Inscripciones con check-in</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">{formatCount(report.summary?.checkIns)}</p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Entradas emitidas</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {formatCount(report.summary?.ticketsPaid)}
          </p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Tasa de asistencia</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {report.summary?.attendanceRate == null
              ? '—'
              : `${Math.round(report.summary.attendanceRate * 100)}%`}
          </p>
        </div>
      </div>
    </section>
  );
}
function OrganizationPostEventReportSection({ report }) {
  const { status, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_ANALYTICS);
  const eligibleEvents = useMemo(
    () =>
      (report?.events || []).filter((event) =>
        ['finished', 'completed'].includes(String(event.eventStatus || event.status || '').toLowerCase())
      ),
    [report]
  );
  const [selectedEventId, setSelectedEventId] = useState('');

  useEffect(() => {
    if (!eligibleEvents.some((event) => event.eventId === selectedEventId))
      setSelectedEventId(eligibleEvents[0]?.eventId || '');
  }, [eligibleEvents, selectedEventId]);

  if (status === 'loading')
    return (
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface">
        <PageLoader text="Verificando acceso..." />
      </div>
    );
  if (status === 'error')
    return <PageErrorBanner message="No pudimos verificar el acceso al informe final." onRetry={retry} />;
  if (!allowed)
    return (
      <section className="rounded-2xl border border-border bg-surface p-8 text-center">
        <h2 className="text-xl font-bold text-text-primary">Informe final</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
          El informe final está disponible en Pro con Analíticas avanzadas.
        </p>
        <Button
          className="mt-5"
          onClick={() => {
            window.location.href = '/settings/billing';
          }}
        >
          Conocer Pro
        </Button>
      </section>
    );
  if (!eligibleEvents.length)
    return (
      <EmptyState
        title={
          report?.events?.length
            ? 'Todavía no hay informes finales disponibles'
            : 'Aún no hay eventos disponibles'
        }
        message={
          report?.events?.length
            ? 'Cuando finalice un evento, vas a poder consultar su informe final desde acá.'
            : 'Aún no hay eventos disponibles para generar un informe final.'
        }
      />
    );

  return (
    <div className="space-y-5">
      {eligibleEvents.length > 1 && (
        <label className="block max-w-xl text-xs font-bold uppercase tracking-wide text-text-muted">
          Evento del informe
          <select
            value={selectedEventId}
            onChange={(event) => setSelectedEventId(event.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-text-primary"
          >
            {eligibleEvents.map((event) => (
              <option key={event.eventId} value={event.eventId}>
                {event.eventName}
                {event.eventDate ? ` · ${new Date(event.eventDate).toLocaleDateString('es-AR')}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {selectedEventId ? (
        <PostEventReportSection eventId={selectedEventId} />
      ) : (
        <EmptyState
          title="Seleccioná un evento"
          message="Elegí un evento finalizado para consultar su informe."
        />
      )}
    </div>
  );
}
export default function OrganizationFinancialSummary({
  report,
  activeEventCount,
  collectionRate,
  onCompare,
}) {
  const paidEntries = Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0);
  const pendingCollection = Number(report?.summary?.pendingCollection || 0);
  const pendingEntries = Number(report?.summary?.ticketsPending || 0);
  const refundedEntries = Number(report?.summary?.ticketsRefunded || 0);
  const currency = report?.summary?.currency;
  const hasPendingCollection = pendingCollection > 0 || pendingEntries > 0;
  const organizationNotices = [
    hasPendingCollection
      ? {
          icon: Wallet,
          tone: 'bg-warning/10 text-warning',
          title: 'Cobranza por resolver',
          detail: `${formatCount(pendingEntries)} entradas por ${formatCurrencyBreakdown(
            pendingCollection,
            currency,
            report?.summary?.totalsByCurrency,
            'pendingCollection'
          )} esperan cobro en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: 'bg-brand-primary/10 text-brand-primary',
          title: 'Cobranza consolidada al día',
          detail: 'No hay cobros pendientes entre los eventos seleccionados.',
        },
    activeEventCount > 0
      ? {
          icon: CalendarDays,
          tone: 'bg-info/10 text-info',
          title: `${formatCount(activeEventCount)} ${
            activeEventCount === 1 ? 'operación en curso' : 'operaciones en curso'
          }`,
          detail: 'Seguimiento centralizado de los eventos que están activos.',
        }
      : {
          icon: CalendarDays,
          tone: 'bg-text-muted/10 text-text-secondary',
          title: 'No hay operaciones activas',
          detail: 'Creá o activá un evento cuando estés listo para comenzar.',
        },
    refundedEntries > 0
      ? {
          icon: RotateCcw,
          tone: 'bg-danger/10 text-danger',
          title: 'Movimientos de reembolso',
          detail: `${formatCount(
            refundedEntries
          )} entradas fueron reembolsadas o canceladas en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: 'bg-brand-primary/10 text-brand-primary',
          title: 'Sin reembolsos recientes',
          detail: 'No hay cancelaciones ni reembolsos para revisar.',
        },
  ];

  const metrics = [
    {
      label: 'Recaudación neta',
      value: formatCurrencyBreakdown(
        report?.summary?.totalIncome,
        currency,
        report?.summary?.totalsByCurrency,
        'totalIncome'
      ),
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
    {
      label: 'Eventos activos',
      value: formatCount(activeEventCount),
      icon: CalendarDays,
    },
  ];

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores principales">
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
export { OrganizationFinanceReport, OrganizationPostEventReportSection, BasicOrganizationReportSection };
