import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CalendarDays, ChevronDown, Lock, PieChart, Ticket, UsersRound } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../services/api';
import { FEATURE_CODES, getFeatureLabel } from '../../services/featureEntitlementService';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { Button } from '../ui/Button';
import { ReportSelect } from '../ui/ReportSelect';
import { PageLoader } from '../ui/PageLoader';
import PageErrorBanner from '../PageErrorBanner';
import { formatFinanceAmount, formatFinanceBuckets } from '../../utils/financeMoney';

const numberFormatter = new Intl.NumberFormat('es-AR');
const formatNumber = (value) => numberFormatter.format(Number(value || 0));
const currencyCode = (currency) => String(currency || '').trim().toUpperCase() || 'UNKNOWN';
const currencyLabel = (currency) => currencyCode(currency) === 'UNKNOWN' ? 'Moneda no registrada' : currencyCode(currency);
const SOURCE_LABELS = { provider: 'Mercado Pago', bank_transfer: 'Transferencia', manual: 'Manual', complimentary: 'Cortesía', other: 'Otro', unknown: 'Sin determinar' };

function Panel({ title, subtitle, children }) {
  return <section className="rounded-xl bg-surface/40 p-5 md:p-7"><div className="mb-6"><h2 className="text-base font-semibold text-text-primary">{title}</h2>{subtitle && <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>}</div>{children}</section>;
}

function EmptyPanel({ children = 'Todavía no hay datos suficientes.' }) {
  return <div className="flex min-h-32 items-center justify-center px-4 text-center text-sm text-text-muted">{children}</div>;
}

function LockedAnalytics() {
  return <section className="flex min-h-56 flex-col items-center justify-center border-y border-border-subtle px-6 py-10 text-center"><div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary/10"><Lock className="text-brand-primary" size={24} /></div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Función premium</p><h2 className="mt-2 text-xl font-bold text-text-primary">{getFeatureLabel(FEATURE_CODES.ADVANCED_ANALYTICS)}</h2><p className="mt-3 max-w-md text-sm text-text-secondary">Compará eventos, seguí tendencias y entendé la asistencia de toda tu organización con datos reales.</p><Link to="/settings/billing" className="mt-6"><Button variant="primary">Mejorar plan</Button></Link></section>;
}

function TrendsPanel({ trends }) {
  if (!trends.length) return <EmptyPanel>Necesitás movimientos registrados para mostrar tendencias.</EmptyPanel>;
  const currencies = [...new Set(trends.map((item) => currencyCode(item.currency)))].sort();
  const periods = new Map();
  for (const item of trends) {
    const key = new Date(item.month).toISOString();
    const point = periods.get(key) || { month: item.month, paidEntries: 0 };
    point.paidEntries += Number(item.paidEntries || 0);
    point[`revenue_${currencyCode(item.currency)}`] = Number(item.revenue || 0);
    periods.set(key, point);
  }
  const data = [...periods.values()].map((item) => ({ ...item, label: new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit' }).format(new Date(item.month)).replace('.', '') }));
  const colors = ['#6B8CFF', '#F0A51B', '#BE7CFF', '#FF7A59', '#34D3E8', '#00E887'];
  return <div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}><CartesianGrid vertical={false} stroke="#25292B" strokeOpacity={0.55} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} dy={8} /><YAxis yAxisId="left" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} width={34} /><YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} width={42} /><Tooltip contentStyle={{ background: '#171B1D', border: '1px solid #303638', borderRadius: 8, color: '#F4F6F5' }} formatter={(value, name, item) => [name === 'Entradas pagadas' ? formatNumber(value) : formatFinanceAmount(value, item.dataKey.replace('revenue_', '')), name]} /><Line yAxisId="left" type="monotone" dataKey="paidEntries" name="Entradas pagadas" stroke="#00E887" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />{currencies.map((currency, index) => <Line key={currency} yAxisId="right" type="monotone" dataKey={`revenue_${currency}`} name={`Recaudación ${currencyLabel(currency)}`} stroke={colors[index % colors.length]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />)}</LineChart></ResponsiveContainer></div>;
}

function SourceBreakdown({ sources }) {
  if (!sources.length) return <EmptyPanel>Sin registros para desglosar por origen.</EmptyPanel>;
  const maxEntries = Math.max(...sources.map((source) => Number(source.entries || 0)), 1);
  return <div className="divide-y divide-border-subtle">{sources.map((source) => <div key={`${source.source}-${source.currency}`} className="py-3"><div className="flex items-center justify-between gap-4"><span className="text-sm text-text-secondary">{SOURCE_LABELS[source.source] || source.source}</span><span className="text-right"><strong className="block text-sm text-text-primary">{formatNumber(source.entries)} entradas · {currencyLabel(source.currency)}</strong><span className="text-xs text-text-muted">{formatFinanceAmount(source.revenue, source.currency)}</span></span></div><div className="mt-2 h-1 overflow-hidden rounded-full bg-input-background"><div className="h-full rounded-full bg-brand-primary/70" style={{ width: `${Math.max((Number(source.entries || 0) / maxEntries) * 100, Number(source.entries || 0) > 0 ? 3 : 0)}%` }} /></div></div>)}</div>;
}

function EventComparison({ events, selectedEventIds = [] }) {
  const [firstId, setFirstId] = useState(events[0]?.eventId || '');
  const [secondId, setSecondId] = useState(events[1]?.eventId || '');
  useEffect(() => {
    const validIds = selectedEventIds.filter((id) => events.some((event) => event.eventId === id));
    if (validIds.length === 2) { setFirstId(validIds[0]); setSecondId(validIds[1]); }
  }, [events, selectedEventIds]);
  const selected = useMemo(() => events.filter((event) => [firstId, secondId].includes(event.eventId)), [events, firstId, secondId]);
  if (events.length < 2) return <EmptyPanel>Necesitás al menos dos eventos para comparar resultados.</EmptyPanel>;
  return <div className="space-y-5"><div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento A<select value={firstId} onChange={(event) => setFirstId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento B<select value={secondId} onChange={(event) => setSecondId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Recaudación por moneda</th><th className="pb-3 text-right">Pagadas</th><th className="pb-3 text-right">Asistencia</th><th className="pb-3 text-right">Ticket promedio</th></tr></thead><tbody>{selected.map((event) => <tr key={event.eventId} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{event.eventName}</td><td className="py-3 text-right text-text-secondary">{formatFinanceBuckets(event.totalsByCurrency, 'revenue').map(({ currency, label }) => <span key={currency} className="block">{label}</span>)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.paidEntries)}</td><td className="py-3 text-right text-text-secondary">{event.attendanceRate == null ? '—' : `${Math.round(event.attendanceRate * 100)}%`}</td><td className="py-3 text-right font-semibold text-text-primary">{formatFinanceBuckets(event.totalsByCurrency, 'averageTicket').map(({ currency, label }) => <span key={currency} className="block">{label}</span>)}</td></tr>)}</tbody></table></div></div>;
}

const formatEventDate = (value) => {
  if (!value) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)).replace('.', '');
};

function AttendanceFilters({ events, filters, onChange, timeView, onTimeViewChange, fixedEventId = '', fixedEventName = '' }) {
  const currentYear = new Date().getFullYear();
  const yearRange = { from: String(currentYear) + '-01-01', to: String(currentYear) + '-12-31' };
  const didInitializePeriod = useRef(false);
  useEffect(() => {
    if (!didInitializePeriod.current && !filters.from && !filters.to) {
      didInitializePeriod.current = true;
      onChange(yearRange);
    }
  }, [filters.from, filters.to, onChange, yearRange.from, yearRange.to]);
  const selectedPeriod = filters.from === yearRange.from && filters.to === yearRange.to ? 'year' : (!filters.from && !filters.to ? 'all' : 'custom');

  return <section className="grid gap-2 md:grid-cols-[minmax(16rem,26rem)_minmax(17rem,27rem)_1fr] md:gap-2">
    {fixedEventId ? <div className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text-primary"><CalendarDays size={18} className="shrink-0 text-text-secondary" aria-hidden="true" /><span className="truncate">{fixedEventName || 'Evento actual'}</span></div> : <ReportSelect label="Filtrar por evento" icon={CalendarDays} value={filters.eventId} onChange={(value) => onChange({ eventId: value })} options={[{ value: '', label: 'Todos los eventos' }, ...events.map((event) => ({ value: event.eventId, label: event.eventName }))]} />}
    <ReportSelect label="Filtrar por período" icon={CalendarDays} value={selectedPeriod} onChange={(value) => {
        if (value === 'year') onChange(yearRange);
        if (value === 'all') onChange({ from: '', to: '' });
      }} options={[{ value: 'year', label: 'Este año' }, { value: 'all', label: 'Todos los períodos' }, ...(selectedPeriod === 'custom' ? [{ value: 'custom', label: 'Período personalizado' }] : [])]} />
    <ReportSelect label="Agrupar asistencia" icon={BarChart3} value={timeView} onChange={onTimeViewChange} options={[{ value: 'day', label: 'Ver por día' }, { value: 'month', label: 'Ver por mes' }]} className="md:w-44 md:justify-self-end" />
  </section>;
}

function AttendanceReport({ data, filters, onFilterChange, fixedEventId = '', fixedEventName = '' }) {
  const [timeView, setTimeView] = useState('day');
  const filteredEvents = data?.events || [];
  const summary = data?.summary || {};
  const attendanceRate = Number(summary.entriesIssued || 0) > 0 ? (Number(summary.checkIns || 0) / Number(summary.entriesIssued || 0)) * 100 : 0;
  const pendingCheckIns = Math.max(Number(summary.entriesIssued || 0) - Number(summary.checkIns || 0), 0);
  const checkInsByMonth = new Map((data?.trends || []).map((item) => {
    const month = new Date(item.month);
    return [String(month.getFullYear()) + '-' + String(month.getMonth()), Number(item.checkIns || 0)];
  }));
  const defaultYear = new Date().getFullYear();
  const rangeStart = filters.from ? new Date(filters.from + 'T00:00:00') : new Date(defaultYear, 0, 1);
  const rangeEnd = filters.to ? new Date(filters.to + 'T23:59:59') : new Date(defaultYear, 11, 31);
  const trendData = [];
  for (let month = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1); month <= rangeEnd; month = new Date(month.getFullYear(), month.getMonth() + 1, 1)) {
    const key = String(month.getFullYear()) + '-' + String(month.getMonth());
    trendData.push({
      label: new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(month).replace('.', ''),
      checkIns: checkInsByMonth.get(key) || 0,
    });
  }
  const attendanceRows = filteredEvents.map((event) => {
    const rate = event.attendanceRate == null ? 0 : Math.round(Number(event.attendanceRate) * 100);
    return { ...event, rate };
  });

  return <div className="space-y-5">
    <AttendanceFilters events={data?.events || []} filters={filters} onChange={onFilterChange} timeView={timeView} onTimeViewChange={setTimeView} fixedEventId={fixedEventId} fixedEventName={fixedEventName} />
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Indicadores de asistencia">
      {[[Ticket, 'Entradas emitidas', formatNumber(summary.entriesIssued)], [UsersRound, 'Inscripciones con check-in', formatNumber(summary.checkIns)], [PieChart, 'Tasa de asistencia', String(Math.round(attendanceRate)) + '%']].map(([Icon, label, value]) => <div key={label} className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"><span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Icon size={24} strokeWidth={1.8} aria-hidden="true" /></span><div><p className="text-sm text-text-secondary">{label}</p><p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p></div></div>)}
    </section>
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
      <div className="rounded-xl border border-border bg-surface p-5 md:p-6"><h2 className="text-lg font-semibold text-text-primary">Asistencia en el tiempo</h2><p className="mt-1 text-sm text-text-secondary">Check-ins registrados en el período seleccionado.</p>{trendData.length ? <div className="mt-5 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={trendData} margin={{ top: 12, right: 12, left: -16, bottom: 8 }} barCategoryGap="72%"><CartesianGrid vertical={false} stroke="#25292B" strokeOpacity={0.55} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip cursor={false} contentStyle={{ background: '#171B1D', border: '1px solid #303638', borderRadius: 8, color: '#F4F6F5' }} formatter={(value) => [formatNumber(value), 'Check-ins']} /><Bar dataKey="checkIns" fill="#00E887" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div> : <EmptyPanel>No hay check-ins registrados para el período seleccionado.</EmptyPanel>}</div>
      <aside className="rounded-xl border border-border bg-surface p-5 md:p-6"><h2 className="text-lg font-semibold text-text-primary">Atención</h2><div className="mt-6 space-y-4"><div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/60 p-4"><span className="grid h-12 w-12 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><UsersRound size={24} aria-hidden="true" /></span><div><p className="text-3xl font-bold text-text-primary">{formatNumber(pendingCheckIns)}</p><p className="mt-1 text-sm text-text-secondary">inscripciones aún sin check-in</p></div></div><div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/60 p-4"><span className="grid h-12 w-12 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><PieChart size={24} aria-hidden="true" /></span><div><p className="text-3xl font-bold text-text-primary">{String(Math.round(attendanceRate)) + '%'}</p><p className="mt-1 text-sm text-text-secondary">asistió a los eventos seleccionados</p></div></div></div></aside>
    </section>
    <section className="overflow-hidden rounded-xl border border-border bg-surface"><div className="border-b border-border-subtle px-5 py-5 md:px-6"><h2 className="text-lg font-semibold text-text-primary">Asistencia por evento</h2><p className="mt-1 text-sm text-text-secondary">Cuenta inscripciones con check-in registrado; cada inscripción se cuenta una vez.</p></div>{!attendanceRows.length ? <EmptyPanel>No hay eventos con datos de asistencia para los filtros seleccionados.</EmptyPanel> : <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b border-border-subtle bg-background/30 text-text-secondary"><tr><th className="px-5 py-3 font-medium md:px-6">Evento</th><th className="px-4 py-3 font-medium">Fecha</th><th className="px-4 py-3 text-right font-medium">Emitidas</th><th className="px-4 py-3 text-right font-medium">Con check-in</th><th className="px-4 py-3 font-medium">Asistencia</th><th className="px-5 py-3 text-right font-medium md:px-6">Acción</th></tr></thead><tbody>{attendanceRows.map((event) => <tr key={event.eventId} className="border-b border-border-subtle last:border-0"><td className="px-5 py-4 font-semibold text-text-primary md:px-6">{event.eventName}</td><td className="px-4 py-4 text-text-secondary">{formatEventDate(event.eventStartDate)}</td><td className="px-4 py-4 text-right text-text-primary">{formatNumber(event.entriesIssued)}</td><td className="px-4 py-4 text-right text-text-primary">{formatNumber(event.checkIns)}</td><td className="px-4 py-4"><div className="flex items-center gap-3"><span className="w-10 font-medium text-text-primary">{event.entriesIssued ? String(event.rate) + '%' : '—'}</span><div className="h-3 min-w-28 flex-1 overflow-hidden rounded-full bg-input-background"><div className="h-full rounded-full bg-brand-primary" style={{ width: String(event.rate) + '%' }} /></div></div></td><td className="px-5 py-4 text-right md:px-6"><Link to={'/event/' + event.eventId} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary">{event.entriesIssued ? 'Ver asistentes' : 'Ver evento'}</Link></td></tr>)}</tbody></table></div>}</section>
  </div>;
}
export default function OrganizationAnalyticsSection({ tab, report, filters = { eventId: '', from: '', to: '' }, onFilterChange = () => {}, selectedEventIds = [], fixedEventId = '', fixedEventName = '' }) {
  const { status: entitlementStatus, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_ANALYTICS);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (entitlementStatus !== 'ready' || !allowed) return undefined;
    let cancelled = false;
    setError('');
    const params = tab === 'checkin' ? Object.fromEntries(Object.entries({ ...filters, eventId: fixedEventId || filters.eventId }).filter(([, value]) => value)) : {};
    api.get('/api/organization/reports/analytics', { params })
      .then((response) => { if (!cancelled) setData(response.data?.data || null); })
      .catch((requestError) => { if (!cancelled) setError(requestError?.response?.data?.error?.message || 'No pudimos cargar esta sección de reportes.'); });
    return () => { cancelled = true; };
  }, [entitlementStatus, allowed, retryKey, tab, filters.eventId, filters.from, filters.to, fixedEventId]);

  if (entitlementStatus === 'loading') return <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface"><PageLoader text="Verificando acceso..." /></div>;
  if (entitlementStatus === 'error') return <PageErrorBanner message="No pudimos verificar el acceso a esta función." onRetry={retry} />;
  if (!allowed) return <LockedAnalytics />;
  if (error) return <PageErrorBanner message={error} onRetry={() => { setData(null); setRetryKey((value) => value + 1); }} />;
  if (!data) return <PageLoader text="Cargando analytics de la organización..." />;

  if (tab === 'sales') return <div className="grid gap-6 lg:grid-cols-2"><Panel title="Tendencia de ventas e ingresos" subtitle="Usa la fecha de venta registrada, no la fecha de creación del evento."><TrendsPanel trends={data.trends || []} /></Panel><Panel title="Origen de entradas" subtitle="Distribución basada en el origen persistido de cada registration."><SourceBreakdown sources={data.sources || []} /></Panel></div>;
  if (tab === 'checkin') return <AttendanceReport data={data} filters={fixedEventId ? { ...filters, eventId: fixedEventId } : filters} onFilterChange={onFilterChange} fixedEventId={fixedEventId} fixedEventName={fixedEventName} />;
  return <Panel title="Comparativa entre eventos" subtitle="Elegí dos eventos para comparar rendimiento real."><EventComparison events={data.events || []} selectedEventIds={selectedEventIds} /></Panel>;
}
