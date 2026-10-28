import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Loader } from '../components/ui/Loader';
import { PageHeader } from '../components/ui/PageHeader';
import { Dialog } from '../components/ui/Dialog';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Building2, CalendarDays, ChevronRight, CircleDollarSign, Clock3, Download, Minus, RefreshCw, Search, Ticket, TrendingUp, WalletCards } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const money = (value, currency = 'ARS', compact = false) => new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'es-AR', {
  style: 'currency', currency, maximumFractionDigits: 0, notation: compact ? 'compact' : 'standard',
}).format(Number(value || 0));
const mrrMoney = (value, currency) => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(Number(value || 0));
const moneyBuckets = (value, currency, buckets = []) => buckets.length > 1
  ? buckets.map((row) => `${row.amount == null ? 'A consultar' : money(row.amount, row.currency)} ${row.currency}`).join(' · ')
  : value == null ? 'A consultar' : money(value, currency || buckets[0]?.currency || 'ARS');
const metricMoney = (metric, field = 'currentByCurrency') => {
  const rows = metric?.[field] || [];
  if (metric?.activeSubscriptions === 0) return metric.expiredSubscriptions > 0 ? 'Sin suscripciones vigentes' : 'Sin suscripciones de pago';
  if (metric?.verifiedSubscriptions === 0 && metric?.unverifiedSubscriptions > 0) return 'Sin cobros verificables';
  if (rows.length > 1) return rows.map((row) => `${row.unknownCount > 0 && row.confirmedCount === 0 ? 'A consultar' : metric?.activeSubscriptions !== undefined ? mrrMoney(row.amount, row.currency) : money(row.amount, row.currency)} ${row.currency}`).join(' · ');
  if (metric?.unknownCount > 0 && metric?.confirmedCount === 0) return 'A consultar';
  return metric?.current == null ? '—' : metric?.activeSubscriptions !== undefined ? mrrMoney(metric.current, metric.currency) : money(metric.current, metric.currency || rows[0]?.currency || 'ARS');
};
const integer = (value) => new Intl.NumberFormat('es-AR').format(Number(value || 0));
const dateLabel = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : 'Sin actividad';
const changePercent = (current, previous) => Number(previous || 0) > 0 ? ((Number(current || 0) - Number(previous)) / Number(previous)) * 100 : null;
const planMrrLabel = (plan) => {
  if (plan.billingMode === 'transactional') return 'Sin cuota';
  if (!plan.activeSubscriptions) return plan.expiredSubscriptions ? 'Suscripción vencida' : 'Sin suscripciones';
  if (!plan.verifiedSubscriptions) return 'Sin cobros verificables';
  return (plan.currentByCurrency || []).map((row) => `${mrrMoney(row.amount, row.currency)} ${row.currency}`).join(' · ');
};

function MetricCard({ icon: Icon, label, metric, color = 'emerald' }) {
  const hasPrevious = metric.previous !== null && metric.previous !== undefined && !metric.mixedCurrencies;
  const current = Number(metric.current || 0);
  const previous = hasPrevious ? Number(metric.previous || 0) : null;
  const change = hasPrevious ? changePercent(current, previous) : null;
  const comparison = !hasPrevious
    ? { label: 'Sin historial', tone: 'border-border bg-white/[.04] text-text-secondary', icon: Minus }
    : change !== null
      ? { label: `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`, tone: change >= 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-red-500/30 bg-red-500/10 text-red-400', icon: change >= 0 ? ArrowUpRight : ArrowDownRight }
      : current > 0
        ? { label: 'Nuevo', tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400', icon: ArrowUpRight }
        : { label: 'Sin cambios', tone: 'border-border bg-white/[.04] text-text-secondary', icon: Minus };
  const ComparisonIcon = comparison.icon;
  const tones = { emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-400/10', cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-400/10', violet: 'bg-violet-500/10 text-violet-400 border-violet-400/10', amber: 'bg-amber-500/10 text-amber-400 border-amber-400/10' };
  if (metric.currencyUnavailable) return <article className="min-w-0 rounded-xl border border-border bg-surface/75 p-4 shadow-sm"><div className="flex items-start gap-3"><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${tones[color]}`}><Icon size={22} strokeWidth={1.8} /></div><div><p className="text-xs font-medium text-text-secondary">{label}</p><p className="mt-2 text-sm font-bold text-text-primary">Moneda no registrada</p><p className="mt-1 text-[10px] text-text-muted">No se puede consolidar con exactitud.</p></div></div></article>;
  if (metric.mixedCurrencies) return <article className="min-w-0 rounded-xl border border-border bg-surface/75 p-4 shadow-sm"><div className="flex items-start gap-3"><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${tones[color]}`}><Icon size={22} strokeWidth={1.8} /></div><div className="min-w-0 flex-1"><p className="text-xs font-medium text-text-secondary">{label} por moneda</p><div className="mt-2 space-y-1">{(metric.currentByCurrency || []).map((row) => <p key={row.currency} className="font-bold text-text-primary">{metric.activeSubscriptions !== undefined ? mrrMoney(row.amount, row.currency) : money(row.amount, row.currency)} <span className="text-xs text-text-muted">{row.currency}</span></p>)}</div><p className="mt-2 text-[10px] text-text-muted">{metric.unverifiedSubscriptions > 0 ? `${integer(metric.unverifiedSubscriptions)} suscripciones sin cobro verificable excluidas.` : metric.source}</p></div></div></article>;
  return <article className="min-w-0 rounded-xl border border-border bg-surface/75 p-4 shadow-sm">
    <div className="flex items-start gap-3">
      <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${tones[color]}`}><Icon size={22} strokeWidth={1.8} /></div>
      <div className="min-w-0 flex-1"><p className="text-xs font-medium text-text-secondary">{label}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2"><p className={`${metric.activeSubscriptions !== undefined && metric.verifiedSubscriptions === 0 ? 'text-base' : 'text-2xl'} font-black tracking-tight text-text-primary`}>{metricMoney(metric)}</p>
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${comparison.tone}`}><ComparisonIcon size={12} aria-hidden="true" />{comparison.label}</span>
        </div><p className="mt-1 text-[10px] leading-4 text-text-muted">{metric.activeSubscriptions === 0 && metric.expiredSubscriptions > 0 ? `${integer(metric.expiredSubscriptions)} suscripciones marcadas activas, con período vencido; fuera del MRR.` : metric.unverifiedSubscriptions > 0 ? `${integer(metric.verifiedSubscriptions)} suscripciones verificadas · ${integer(metric.unverifiedSubscriptions)} sin cobro verificable. ${metric.source}` : metric.unknownCount > 0 ? `${integer(metric.confirmedCount)} operaciones conciliadas · ${integer(metric.unknownCount)} pendientes de conciliación` : hasPrevious ? `vs. período anterior · ${money(previous, metric.currency)}` : metric.source}</p>
      </div>
    </div>
  </article>;
}

function ActivityMetric({ icon: Icon, label, current, previous, format = integer, percentagePoints = false }) {
  const hasPrevious = previous !== null && previous !== undefined;
  const currentNumber = Number(current || 0);
  const previousNumber = hasPrevious ? Number(previous || 0) : null;
  const change = hasPrevious
    ? percentagePoints
      ? currentNumber - previousNumber
      : previousNumber > 0
        ? ((currentNumber - previousNumber) / previousNumber) * 100
        : currentNumber === 0 ? 0 : null
    : null;
  const positive = change !== null && change > 0;
  const negative = change !== null && change < 0;
  const badgeTone = positive
    ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
    : negative
      ? 'border-red-400/30 bg-red-400/10 text-red-300'
      : 'border-border bg-white/[.04] text-text-secondary';

  return <div className="min-w-0 border-border-subtle px-4 first:pl-0 last:pr-0 lg:border-l lg:first:border-l-0">
    <p className="flex items-center gap-2 text-xs font-medium text-text-secondary"><Icon size={18} className="text-slate-300" strokeWidth={1.8} />{label}</p>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <strong className="text-2xl font-black tabular-nums tracking-tight text-text-primary">{format(currentNumber)}</strong>
      {hasPrevious && change === null && <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[10px] font-black text-emerald-300">Nuevo</span>}
      {change !== null && <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-black ${badgeTone}`}>
        {positive ? <ArrowUpRight size={12} aria-hidden="true" /> : negative ? <ArrowDownRight size={12} aria-hidden="true" /> : null}
        {positive ? '+' : ''}{percentagePoints ? `${change.toFixed(1)} p.p.` : `${change.toFixed(1)}%`}
      </span>}
    </div>
    <p className="mt-2 text-[10px] text-text-muted">{hasPrevious ? `vs. período anterior (${format(previousNumber)})` : 'Sin base anterior disponible'}</p>
  </div>;
}

function FinancialTooltip({ active, payload, label, currency = 'ARS' }) {
  if (!active || !payload?.length) return null;
  return <div className="min-w-52 rounded-xl border border-border bg-surface-elevated/95 p-3 shadow-2xl backdrop-blur-xl">
    <p className="mb-2 border-b border-border-subtle pb-2 text-xs font-bold capitalize text-text-primary">{label}</p>
    {payload.map((item) => <div key={item.dataKey} className="flex items-center justify-between gap-5 py-1 text-xs"><span className="flex items-center gap-2 text-text-secondary"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><strong className="text-text-primary">{money(item.value, currency)}</strong></div>)}
  </div>;
}

function RevenueChart({ data, currency = null }) {
  const currencies = [...new Set(data.map((item) => item.currency).filter(Boolean))];
  if (!currency && currencies.length > 1) return <div className="space-y-4">{currencies.map((code) => <RevenueChart key={code} data={data.filter((item) => item.currency === code)} currency={code} />)}</div>;
  const displayCurrency = currency || currencies[0] || 'ARS';
  const chartData = data.map((item) => ({ ...item, name: new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(new Date(item.month)).replace('.', '') }));
  const hasData = chartData.some((item) => item.commissions > 0);
  return <section className="rounded-xl border border-border bg-surface/70 p-4 lg:p-5">
    <div className="mb-5"><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><BarChart3 size={20} className="text-brand-primary" />Comisiones confirmadas · {displayCurrency}</h2><p className="mt-1 text-xs text-text-muted">Importes conciliados con Mercado Pago, descontadas las reversiones registradas. No implican liquidación bancaria.</p></div>
    {!hasData ? <div className="grid h-[285px] place-items-center rounded-lg border border-dashed border-border-subtle bg-background/25 text-center"><div><TrendingUp className="mx-auto mb-3 text-text-muted" size={30} /><p className="text-sm font-semibold text-text-primary">Sin comisiones confirmadas en este período</p><p className="mt-1 max-w-sm text-xs text-text-muted">El volumen vendido por las organizaciones se muestra aparte y no se cuenta como ingreso de IdentifiKte.</p></div></div> :
      <div className="h-[285px] w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 8, right: 10, left: 4, bottom: 0 }}>
        <defs><linearGradient id="commissionFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#26e5a4" stopOpacity={0.3} /><stop offset="100%" stopColor="#26e5a4" stopOpacity={0.01} /></linearGradient></defs>
        <CartesianGrid stroke="rgba(148,163,184,.12)" vertical /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#8b989d', fontSize: 10 }} minTickGap={24} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#8b989d', fontSize: 10 }} width={68} tickFormatter={(value) => money(value, displayCurrency, true)} /><Tooltip content={<FinancialTooltip currency={displayCurrency} />} /><Area type="monotone" dataKey="commissions" name={`Comisiones ${displayCurrency}`} stroke="#26e5a4" strokeWidth={2.5} fill="url(#commissionFill)" dot={{ r: 3, fill: '#26e5a4', strokeWidth: 0 }} activeDot={{ r: 5 }} />
      </AreaChart></ResponsiveContainer></div>}
  </section>;
}

const billingLabels = { current: ['Al día', 'text-emerald-400', 'bg-emerald-400'], pending: ['Por cobrar', 'text-amber-400', 'bg-amber-400'], overdue: ['Vencido', 'text-red-400', 'bg-red-400'], failed: ['Con fallos', 'text-red-400', 'bg-red-400'] };
const planTone = (name = '') => {
  const normalized = name.toLowerCase();
  if (normalized.includes('enterprise')) return 'border-violet-400/30 bg-violet-400/15 text-violet-300';
  if (normalized.includes('pro')) return 'border-blue-400/30 bg-blue-400/15 text-blue-300';
  if (normalized.includes('standard') || normalized.includes('starter')) return 'border-emerald-400/30 bg-emerald-400/15 text-emerald-300';
  return 'border-border bg-white/[.04] text-text-secondary';
};
const ATTENTION_META = {
  all: { title: 'Atención financiera', description: 'Incidencias y vencimientos que requieren seguimiento.' },
  overdue: { title: 'Cobros vencidos', description: 'Facturas fuera de término que requieren seguimiento.', billingStatus: 'overdue' },
  renewal: { title: 'Renovaciones próximas', description: 'Suscripciones que vencen durante los próximos 30 días.' },
  reconciliation: { title: 'Conciliaciones pendientes', description: 'Pagos que requieren validación manual antes de acreditarse.' },
  failed: { title: 'Fallos de cobro', description: 'Intentos de pago fallidos dentro del período seleccionado.', billingStatus: 'failed' },
};

export default function SuperadminPlatformDashboardPage() {
  const toast = useToast();
  const tableRef = useRef(null);
  const tableRequestId = useRef(0);
  const [data, setData] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('12');
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [billingStatus, setBillingStatus] = useState('');
  const [filteredOrganizations, setFilteredOrganizations] = useState(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState('');
  const [attentionView, setAttentionView] = useState(null);

  useEffect(() => { const timeout = window.setTimeout(() => setSearchQuery(search.trim()), 350); return () => window.clearTimeout(timeout); }, [search]);
  useEffect(() => { api.get('/api/superadmin/organizations', { params: { page: 1, limit: 100 } }).then((response) => setOrganizations(response.data.data?.organizations || [])).catch(() => setOrganizations([])); }, []);

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await api.get('/api/superadmin/platform-dashboard', { params: { period } });
      setData(response.data.data);
    } catch (err) {
      const message = err.response?.data?.error?.message || 'No se pudieron cargar los reportes globales.';
      setError(message);
    } finally { setLoading(false); }
  }, [period]);
  useEffect(() => { void loadData(); }, [loadData]);

  const hasTableFilters = Boolean(searchQuery || organizationId || billingStatus);
  const tableFilterKey = JSON.stringify([period, searchQuery, organizationId, billingStatus]);
  const loadTableData = useCallback(async () => {
    const requestId = ++tableRequestId.current;
    setTableError('');
    if (!hasTableFilters) { setFilteredOrganizations(null); setTableLoading(false); return; }
    setTableLoading(true);
    try {
      const response = await api.get('/api/superadmin/platform-dashboard', { params: { period, ...(searchQuery ? { search: searchQuery } : {}), ...(organizationId ? { organizationId } : {}), ...(billingStatus ? { billingStatus } : {}) } });
      if (requestId === tableRequestId.current) setFilteredOrganizations({ key: tableFilterKey, rows: response.data.data?.organizations || [] });
    } catch {
      if (requestId === tableRequestId.current) setTableError('No se pudo actualizar el detalle de organizaciones.');
    } finally { if (requestId === tableRequestId.current) setTableLoading(false); }
  }, [period, searchQuery, organizationId, billingStatus, hasTableFilters, tableFilterKey]);
  useEffect(() => { void loadTableData(); }, [loadTableData]);
  useEffect(() => {
    const refresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') { void loadData(); void loadTableData(); }
    }, 60_000);
    return () => window.clearInterval(refresh);
  }, [loadData, loadTableData]);

  const maxPlanOrganizations = useMemo(() => Math.max(1, ...(data?.planDistribution || []).map((item) => item.organizations)), [data]);
  const visibleOrganizations = hasTableFilters ? (filteredOrganizations?.key === tableFilterKey ? filteredOrganizations.rows : []) : (data?.organizations || []);
  const exportReport = async () => {
    try {
      const response = await api.get('/api/superadmin/platform-dashboard/export', { params: { period }, responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `identifikte-reporte-plataforma-${new Date().toISOString().slice(0, 10)}.xlsx`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      toast.success('Reporte global de IdentifiKte preparado.');
    } catch (requestError) {
      toast.error(requestError.response?.data?.error?.message || 'No se pudo preparar el reporte Excel.');
    }
  };
  const reviewBilling = (status) => { setBillingStatus(status); window.setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100); };
  const focusAttentionOrganization = (item) => {
    setOrganizationId(item.orgId);
    setBillingStatus(ATTENTION_META[item.type]?.billingStatus || '');
    setAttentionView(null);
    window.setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };
  const attentionItems = (data?.alertDetails || []).filter((item) => !attentionView || attentionView === 'all' || item.type === attentionView);
  const attentionMeta = ATTENTION_META[attentionView] || ATTENTION_META.all;

  return <div className="flex h-screen overflow-hidden bg-background page-transition-enter"><Sidebar /><main className="custom-scrollbar min-w-0 flex-1 overflow-y-auto px-4 pb-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:pt-6 md:p-6 xl:p-7">
    <PageHeader badge="SUPERADMIN · PLATAFORMA" title="Reportes de IdentifiKte" subtitle="Ingresos propios, cobros por atender y actividad de las organizaciones. Las cifras de esta vista abarcan toda la plataforma." actions={<><label className="relative"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={17} /><select aria-label="Período del reporte" value={period} onChange={(event) => setPeriod(event.target.value)} className="h-10 min-w-44 appearance-none rounded-lg border border-border bg-surface pl-10 pr-8 text-xs font-semibold text-text-primary outline-none transition focus:border-brand-primary"><option value="3">Últimos 3 meses</option><option value="6">Últimos 6 meses</option><option value="12">Últimos 12 meses</option><option value="24">Últimos 24 meses</option></select></label><button type="button" onClick={exportReport} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-brand-primary bg-brand-primary/10 px-4 text-xs font-bold text-brand-primary transition hover:bg-brand-primary hover:text-black disabled:opacity-50"><Download size={17} aria-hidden="true" /> Exportar reporte global</button></>} />
    <PageErrorBanner message={error} onRetry={loadData} />
    {loading && !data ? <div className="grid min-h-[65vh] place-items-center"><div className="text-center"><Loader className="mx-auto mb-4 h-14 w-14" /><p className="text-sm font-bold text-text-primary">Actualizando reporte…</p><p className="mt-1 text-xs text-text-muted">Consolidando métricas financieras y operativas.</p></div></div> : data && <div className="space-y-4" aria-busy={loading}>
      <section aria-labelledby="owner-revenue-title" className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-2"><div><h2 id="owner-revenue-title" className="text-lg font-bold text-text-primary">Recurrencia y comisiones de IdentifiKte</h2><p className="mt-1 text-xs text-text-secondary">Indicadores propios de la plataforma, separados por moneda y por tipo de ingreso.</p></div><span className="rounded-full border border-brand-primary/20 bg-brand-primary/10 px-3 py-1 text-xs font-semibold text-brand-primary">Vista global</span></div><div className="grid gap-3 md:grid-cols-2"><MetricCard icon={CircleDollarSign} label="Suscripciones SaaS · MRR verificable" metric={data.metrics.mrr} /><MetricCard icon={WalletCards} label="Comisiones netas confirmadas por MP" metric={data.metrics.commissionsCollected} color="cyan" /></div><p className="text-xs leading-5 text-text-muted">El MRR es una tasa mensual basada en renovaciones pagadas y vigentes; no es un cobro adicional del período. Las comisiones requieren conciliación con Mercado Pago. Este reporte no descuenta gastos ni impuestos.</p></section>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,2.15fr)_minmax(320px,.85fr)]"><RevenueChart data={data.monthly || []} /><aside className="overflow-hidden rounded-xl border border-border bg-surface/70"><div className="flex items-center justify-between border-b border-border-subtle px-4 py-3.5"><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><AlertTriangle size={19} className="text-amber-400" />Atención financiera</h2><button type="button" onClick={() => setAttentionView('all')} className="text-[11px] font-bold text-brand-primary hover:underline">Ver todas</button></div><div className="divide-y divide-border-subtle px-4">
        {[{ label: 'Cobros vencidos', detail: 'Requieren seguimiento', value: data.alerts.overdueInvoices, type: 'overdue', tone: 'text-red-400' }, { label: 'Renovaciones próximas', detail: 'Dentro de los próximos 30 días', value: data.alerts.upcomingRenewals, type: 'renewal', tone: 'text-amber-400' }, { label: 'Conciliaciones pendientes', detail: 'Requieren revisión manual', value: data.alerts.pendingReconciliations, type: 'reconciliation', tone: 'text-amber-400' }, { label: 'Fallos de cobro', detail: `Durante los últimos ${period} meses`, value: data.alerts.failedPayments, type: 'failed', tone: 'text-red-400' }].map((alert) => <button key={alert.label} type="button" onClick={() => setAttentionView(alert.type)} className="flex min-h-14 w-full items-center gap-3 py-3 text-left transition-colors hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[.04] text-sm font-black ${alert.value ? alert.tone : 'text-emerald-400'}`}>{alert.value}</span><span className="min-w-0 flex-1"><strong className="block text-xs text-text-primary">{alert.label}</strong><small className="text-[10px] text-text-muted">{alert.value ? alert.detail : 'Todo en orden'}</small></span><ChevronRight size={15} className="text-text-muted" /></button>)}
      </div><div className="grid grid-cols-2 gap-2 border-t border-border-subtle p-3"><button type="button" onClick={() => setAttentionView('overdue')} className="min-h-10 rounded-lg bg-brand-primary px-3 py-2 text-xs font-black text-black hover:brightness-110">Revisar cobros</button><button type="button" onClick={() => setAttentionView('reconciliation')} className="min-h-10 rounded-lg border border-border px-3 py-2 text-xs font-bold text-text-primary hover:border-brand-primary">Ver conciliaciones</button></div></aside></section>
      <section aria-labelledby="pending-income-title" className="grid gap-3 rounded-xl border border-border bg-surface/50 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center"><div><h2 id="pending-income-title" className="flex items-center gap-2 text-sm font-bold text-text-primary"><Clock3 size={17} className="text-amber-400" />Comisiones todavía sin confirmar</h2><p className="mt-1 text-xs leading-5 text-text-secondary">El importe solicitado en pagos pendientes es una estimación. No se suma a los ingresos hasta contar con la confirmación correspondiente.</p></div><MetricCard icon={Clock3} label="Comisión solicitada en pagos pendientes" metric={data.metrics.commissionsReceivable} color="violet" /></section>
      <section aria-label="Planes contratados" className="max-w-4xl"><article className="rounded-xl border border-border bg-surface/70 p-4"><div className="mb-4 grid grid-cols-[minmax(0,1fr)_80px_minmax(110px,auto)] items-end gap-4"><div><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><CircleDollarSign size={20} className="text-brand-primary" />Distribución por plan</h2><p className="mt-1 text-[10px] text-text-muted">Organizaciones por plan y MRR verificable según renovaciones pagadas</p></div><span className="text-right text-[10px] uppercase tracking-wide text-text-muted">Organizaciones</span><span className="text-right text-[10px] uppercase tracking-wide text-text-muted">MRR</span></div><div className="space-y-3">{(data.planDistribution || []).map((plan) => { const organizationsCount = Number(plan.organizations || 0); const barWidth = organizationsCount > 0 ? (organizationsCount / maxPlanOrganizations) * 100 : 0; return <div key={plan.planName} className="grid min-h-7 grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[96px_minmax(70px,1fr)_80px_minmax(110px,auto)] items-center gap-4 text-xs"><strong className="truncate text-text-primary">{plan.planName}</strong><div className="h-3 overflow-hidden rounded-full bg-white/[.07]" role="img" aria-label={`${plan.planName}: ${integer(organizationsCount)} organizaciones`}><div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-brand-primary shadow-[0_0_14px_rgba(38,229,164,.2)] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${barWidth}%` }} /></div><span className="text-right font-bold tabular-nums text-text-secondary">{integer(organizationsCount)}</span><span className="text-right font-bold tabular-nums text-text-primary" title={plan.unverifiedSubscriptions ? `${integer(plan.unverifiedSubscriptions)} suscripciones sin renovación pagada verificable` : undefined}>{planMrrLabel(plan)}</span></div>; })}{!data.planDistribution?.length && <p className="py-8 text-center text-xs text-text-muted">Sin planes activos para mostrar.</p>}</div></article></section>
      <div className="border-t border-border-subtle pt-5"><h2 className="text-lg font-bold text-text-primary">Actividad de las organizaciones</h2><p className="mt-1 text-xs leading-5 text-text-secondary">Estas ventas pertenecen a los organizadores. Sirven para medir el uso de IdentifiKte, pero no son ingresos de la plataforma.</p></div>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
        <MetricCard icon={BarChart3} label="Volumen bruto de entradas de clientes" metric={data.metrics.processedVolume} color="amber" />
        <article className="rounded-xl border border-border bg-surface/70 p-4"><div className="mb-5"><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><TrendingUp size={20} className="text-brand-primary" />Actividad de la plataforma</h2><p className="mt-1 text-[10px] text-text-muted">Indicadores reales del período seleccionado comparados con el período anterior.</p></div><div className="grid grid-cols-2 gap-y-5 lg:grid-cols-4 lg:gap-y-0"><ActivityMetric icon={Building2} label="Organizaciones activas" current={data.platform.activeOrganizations} previous={data.platform.previousActiveOrganizations} /><ActivityMetric icon={CalendarDays} label="Eventos activos" current={data.platform.activeEvents} previous={data.platform.previousActiveEvents} /><ActivityMetric icon={Ticket} label="Entradas vendidas" current={data.platform.ticketsSold} previous={data.platform.previousTicketsSold} /><ActivityMetric icon={TrendingUp} label="Tasa de pago" current={data.platform.paymentRate} previous={data.platform.previousPaymentRate} format={(value) => `${Number(value).toFixed(1)}%`} percentagePoints /></div></article>
      </section>
      <section ref={tableRef} className="scroll-mt-5 overflow-hidden rounded-xl border border-border bg-surface/70"><div className="flex flex-col gap-3 border-b border-border-subtle p-4 lg:flex-row lg:items-center lg:justify-between"><div><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><Building2 size={19} className="text-brand-primary" />Detalle por organización</h2><p className="mt-1 text-xs text-text-secondary">Los filtros solo afectan esta tabla. Las cifras globales de IdentifiKte permanecen intactas.</p></div><div className="grid gap-2 sm:grid-cols-3"><label className="relative sm:min-w-56"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={15} /><input aria-label="Buscar organización en la tabla" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar organización…" className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-text-primary outline-none focus:border-brand-primary" /></label><select aria-label="Filtrar tabla por organización" value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-text-primary outline-none focus:border-brand-primary"><option value="">Todas las organizaciones</option>{organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</select><select aria-label="Filtrar tabla por estado de cobro" value={billingStatus} onChange={(event) => setBillingStatus(event.target.value)} className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-text-primary outline-none focus:border-brand-primary"><option value="">Todos los estados</option><option value="current">Al día</option><option value="pending">Por cobrar</option><option value="overdue">Vencido</option><option value="failed">Con fallos</option></select></div></div><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-xs"><thead className="border-b border-border-subtle bg-background/35 text-[10px] uppercase tracking-wide text-text-muted"><tr><th className="px-4 py-3">Organización</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3 text-center">Eventos</th><th className="px-4 py-3 text-right">Comisión confirmada</th><th className="px-4 py-3 text-right">Volumen de clientes</th><th className="px-4 py-3">Estado de cobro</th><th className="px-4 py-3">Última actividad</th></tr></thead><tbody className="divide-y divide-border-subtle">{visibleOrganizations.map((org) => { const state = billingLabels[org.billingStatus] || billingLabels.pending; return <tr key={org.orgId} className="hover:bg-white/[.025]"><td className="px-4 py-3 font-bold text-text-primary">{org.orgName}</td><td className="px-4 py-3"><span className={`rounded-full border px-2.5 py-1 font-bold ${planTone(org.planName)}`}>{org.planName}</span></td><td className="px-4 py-3 text-center text-text-secondary">{integer(org.eventCount)}</td><td className="px-4 py-3 text-right font-semibold text-text-primary">{moneyBuckets(org.platformRevenue, org.currency, org.platformRevenueByCurrency || [])}</td><td className="px-4 py-3 text-right font-semibold text-text-primary">{moneyBuckets(org.totalVolume, org.currency, org.totalVolumeByCurrency || [])}</td><td className={`px-4 py-3 font-semibold ${state[1]}`}><span className={`mr-2 inline-block h-2 w-2 rounded-full ${state[2]}`} />{state[0]}</td><td className="px-4 py-3 text-text-secondary">{dateLabel(org.lastActivity)}</td></tr>; })}</tbody></table></div>{tableError && <p role="alert" className="border-b border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">{tableError} <button type="button" onClick={() => void loadTableData()} className="ml-2 font-semibold underline">Reintentar</button></p>}{tableLoading && <p className="px-4 py-3 text-xs text-text-secondary">Actualizando organizaciones…</p>}{!tableLoading && !tableError && !visibleOrganizations.length && <div className="grid min-h-36 place-items-center text-center"><div><Building2 className="mx-auto mb-2 text-text-muted" size={27} /><p className="text-sm font-semibold text-text-primary">No hay organizaciones con estos filtros</p><button type="button" onClick={() => { setSearch(''); setOrganizationId(''); setBillingStatus(''); }} className="mt-2 text-xs font-bold text-brand-primary hover:underline">Limpiar filtros</button></div></div>}<footer className="flex items-center justify-between border-t border-border-subtle px-4 py-2.5 text-[10px] text-text-muted"><span>{integer(visibleOrganizations.length)} organizaciones</span><button type="button" onClick={() => { void loadData(); void loadTableData(); }} disabled={loading || tableLoading} className="flex items-center gap-1.5 font-semibold hover:text-text-primary disabled:opacity-50"><RefreshCw size={12} className={loading || tableLoading ? 'animate-spin' : ''} />{loading || tableLoading ? 'Actualizando…' : 'Actualizar'}</button></footer></section>
    </div>}
    <Dialog isOpen={Boolean(attentionView)} onClose={() => setAttentionView(null)} title={attentionMeta.title} description={attentionMeta.description} size="wide">
      <div className="space-y-4">
        {attentionItems.length ? <div className="max-h-[52vh] divide-y divide-border-subtle overflow-y-auto rounded-xl border border-border bg-background/45 custom-scrollbar">{attentionItems.map((item) => <div key={`${item.type}-${item.id}`} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center"><div className="min-w-0"><p className="truncate text-sm font-bold text-text-primary">{item.orgName}</p><p className="mt-0.5 text-xs text-text-muted">Plan {item.planName}</p></div><div className="text-left sm:text-right"><p className="text-sm font-bold text-text-primary">{item.currencyUnavailable ? `${item.amount ?? '—'} · Moneda no registrada` : money(item.amount, item.currency)}</p>{!item.currencyUnavailable ? <p className="text-[10px] uppercase tracking-wide text-text-muted">{item.currency}</p> : <p className="text-[10px] uppercase tracking-wide text-text-muted">UNKNOWN</p>}</div><div className="text-left sm:min-w-32 sm:text-right"><p className="text-xs font-semibold text-text-secondary">{dateLabel(item.effectiveAt)}</p><p className="text-[10px] capitalize text-text-muted">{String(item.status || '').replaceAll('_', ' ')}</p></div><button type="button" onClick={() => focusAttentionOrganization(item)} className="min-h-9 rounded-lg border border-border px-3 text-xs font-bold text-brand-primary hover:border-brand-primary hover:bg-brand-primary/10">Ver organización</button></div>)}</div> : <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.06] px-5 py-8 text-center"><p className="font-bold text-emerald-300">Todo en orden</p><p className="mt-1 text-sm text-text-secondary">No hay registros que requieran atención en esta categoría.</p></div>}
        <div className="flex justify-end gap-2"><button type="button" onClick={() => setAttentionView(null)} className="min-h-10 rounded-lg border border-border px-4 text-xs font-bold text-text-primary hover:border-brand-primary">Cerrar</button>{attentionMeta.billingStatus && attentionItems.length > 0 && <button type="button" onClick={() => { const status = attentionMeta.billingStatus; setAttentionView(null); reviewBilling(status); }} className="min-h-10 rounded-lg bg-brand-primary px-4 text-xs font-black text-black hover:brightness-110">Filtrar organizaciones</button>}</div>
      </div>
    </Dialog>
  </main></div>;
}
