import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Lock, Ticket, UsersRound } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../services/api';
import { FEATURE_CODES, getFeatureLabel } from '../../services/featureEntitlementService';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { Button } from '../ui/Button';
import { PageLoader } from '../ui/PageLoader';
import PageErrorBanner from '../PageErrorBanner';

const numberFormatter = new Intl.NumberFormat('es-AR');
const moneyFormatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const formatNumber = (value) => numberFormatter.format(Number(value || 0));
const formatMoney = (value) => moneyFormatter.format(Number(value || 0));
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
  const data = trends.map((item) => ({ ...item, label: new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit' }).format(new Date(item.month)).replace('.', '') }));
  return <div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}><CartesianGrid vertical={false} stroke="#25292B" strokeOpacity={0.55} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} dy={8} /><YAxis yAxisId="left" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} width={34} /><YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} width={42} /><Tooltip contentStyle={{ background: '#171B1D', border: '1px solid #303638', borderRadius: 8, color: '#F4F6F5' }} formatter={(value, name) => [name === 'Revenue' ? formatMoney(value) : formatNumber(value), name === 'Revenue' ? 'Recaudación' : 'Entradas pagadas']} /><Line yAxisId="left" type="monotone" dataKey="paidEntries" name="Paid entries" stroke="#00E887" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /><Line yAxisId="right" type="monotone" dataKey="revenue" name="Revenue" stroke="#6B8CFF" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer></div>;
}

function SourceBreakdown({ sources }) {
  if (!sources.length) return <EmptyPanel>Sin registros para desglosar por origen.</EmptyPanel>;
  const maxEntries = Math.max(...sources.map((source) => Number(source.entries || 0)), 1);
  return <div className="divide-y divide-border-subtle">{sources.map((source) => <div key={source.source} className="py-3"><div className="flex items-center justify-between gap-4"><span className="text-sm text-text-secondary">{SOURCE_LABELS[source.source] || source.source}</span><span className="text-right"><strong className="block text-sm text-text-primary">{formatNumber(source.entries)} entradas</strong><span className="text-xs text-text-muted">{formatMoney(source.revenue)}</span></span></div><div className="mt-2 h-1 overflow-hidden rounded-full bg-input-background"><div className="h-full rounded-full bg-brand-primary/70" style={{ width: `${Math.max((Number(source.entries || 0) / maxEntries) * 100, Number(source.entries || 0) > 0 ? 3 : 0)}%` }} /></div></div>)}</div>;
}

function EventComparison({ events }) {
  const [firstId, setFirstId] = useState(events[0]?.eventId || '');
  const [secondId, setSecondId] = useState(events[1]?.eventId || '');
  const selected = useMemo(() => events.filter((event) => [firstId, secondId].includes(event.eventId)), [events, firstId, secondId]);
  if (events.length < 2) return <EmptyPanel>Necesitás al menos dos eventos para comparar resultados.</EmptyPanel>;
  return <div className="space-y-5"><div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento A<select value={firstId} onChange={(event) => setFirstId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento B<select value={secondId} onChange={(event) => setSecondId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Recaudación</th><th className="pb-3 text-right">Pagadas</th><th className="pb-3 text-right">Asistencia</th><th className="pb-3 text-right">Ticket promedio</th></tr></thead><tbody>{selected.map((event) => <tr key={event.eventId} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{event.eventName}</td><td className="py-3 text-right text-text-secondary">{formatMoney(event.revenue)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.paidEntries)}</td><td className="py-3 text-right text-text-secondary">{event.attendanceRate == null ? '—' : `${Math.round(event.attendanceRate * 100)}%`}</td><td className="py-3 text-right font-semibold text-text-primary">{formatMoney(event.averageTicket)}</td></tr>)}</tbody></table></div></div>;
}

function AttendanceFilters({ events, filters, onChange }) {
  const invalidRange = filters.from && filters.to && filters.from > filters.to;
  return <div className="py-1">
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-[220px] flex-1 text-xs font-semibold uppercase tracking-wide text-text-muted">Evento<select value={filters.eventId} onChange={(event) => onChange({ eventId: event.target.value })} className="mt-2 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-medium normal-case tracking-normal text-text-primary"><option value="">Todos los eventos</option>{events.map((event) => <option key={event.eventId} value={event.eventId}>{event.eventName}</option>)}</select></label>
      <label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Desde<input type="date" value={filters.from} onChange={(event) => onChange({ from: event.target.value })} className="mt-2 block h-10 rounded-lg border border-border bg-background px-3 text-sm font-medium normal-case tracking-normal text-text-primary" /></label>
      <label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Hasta<input type="date" value={filters.to} onChange={(event) => onChange({ to: event.target.value })} className="mt-2 block h-10 rounded-lg border border-border bg-background px-3 text-sm font-medium normal-case tracking-normal text-text-primary" /></label>
      {(filters.eventId || filters.from || filters.to) && <button type="button" onClick={() => onChange({ eventId: '', from: '', to: '' })} className="h-10 rounded-lg px-3 text-xs font-semibold text-brand-primary hover:bg-brand-primary/10">Limpiar filtros</button>}
    </div>
    {invalidRange && <p className="mt-3 text-xs font-medium text-danger" role="alert">La fecha desde debe ser anterior o igual a la fecha hasta.</p>}
  </div>;
}

function AttendanceReport({ data, filters, onFilterChange }) {
  const filteredEvents = data?.events || [];
  const summary = data?.summary || {};
  const attendanceRate = Number(summary.entriesIssued || 0) > 0 ? (Number(summary.checkIns || 0) / Number(summary.entriesIssued || 0)) * 100 : 0;
  const pendingCheckIns = Math.max(Number(summary.entriesIssued || 0) - Number(summary.checkIns || 0), 0);
  const chartData = filteredEvents.map((event) => ({ name: event.eventName, attendance: Math.round(Number(event.attendanceRate || 0) * 100) }));
  return <div className="space-y-5">
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5"><AttendanceFilters events={data?.events || []} filters={filters} onChange={onFilterChange} /></div>
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Indicadores de asistencia">
      {[[Ticket, 'Entradas emitidas', formatNumber(summary.entriesIssued)], [UsersRound, 'Presentes', formatNumber(summary.checkIns)], [CalendarDays, 'Tasa de asistencia', `${Math.round(attendanceRate)}%`]].map(([Icon, label, value]) => <div key={label} className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"><span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Icon size={24} strokeWidth={1.8} aria-hidden="true" /></span><div><p className="text-sm text-text-secondary">{label}</p><p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p></div></div>)}
    </section>
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
      <Panel title="Asistencia por evento" subtitle="Porcentaje de check-ins sobre las entradas emitidas.">
        {chartData.length ? <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 12, right: 12, left: -16, bottom: 8 }}><CartesianGrid vertical={false} stroke="#25292B" strokeOpacity={0.55} /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} interval={0} angle={chartData.length > 3 ? -18 : 0} textAnchor={chartData.length > 3 ? 'end' : 'middle'} height={chartData.length > 3 ? 46 : 28} /><YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} axisLine={false} tickLine={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip contentStyle={{ background: '#171B1D', border: '1px solid #303638', borderRadius: 8, color: '#F4F6F5' }} formatter={(value) => [`${value}%`, 'Asistencia']} /><Bar dataKey="attendance" fill="#00E887" radius={[5, 5, 0, 0]} maxBarSize={52} /></BarChart></ResponsiveContainer></div> : <EmptyPanel>No hay eventos con datos de asistencia para los filtros seleccionados.</EmptyPanel>}
      </Panel>
      <aside className="rounded-xl border border-border bg-surface p-5 md:p-6"><h2 className="text-lg font-semibold text-text-primary">Atención</h2><p className="mt-1 text-sm text-text-secondary">Resumen del período seleccionado.</p><div className="mt-5 space-y-3"><div className="rounded-xl border border-border-subtle bg-background/60 p-4"><p className="text-3xl font-bold text-text-primary">{formatNumber(pendingCheckIns)}</p><p className="mt-1 text-sm text-text-secondary">personas aún no hicieron check-in</p></div><div className="rounded-xl border border-border-subtle bg-background/60 p-4"><p className="text-3xl font-bold text-text-primary">{Math.round(attendanceRate)}%</p><p className="mt-1 text-sm text-text-secondary">asistió a los eventos seleccionados</p></div></div></aside>
    </section>
    <Panel title="Detalle de asistencia" subtitle={`${formatNumber(summary.eventCount)} ${summary.eventCount === 1 ? 'evento analizado' : 'eventos analizados'} en el período seleccionado.`}>
      {!filteredEvents.length ? <EmptyPanel>No hay eventos con datos de asistencia para los filtros seleccionados.</EmptyPanel> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Emitidas</th><th className="pb-3 text-right">Presentes</th><th className="pb-3 text-right">Asistencia</th></tr></thead><tbody>{filteredEvents.map((event) => <tr key={event.eventId} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{event.eventName}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.entriesIssued)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.checkIns)}</td><td className="py-3 text-right font-semibold text-text-primary">{event.attendanceRate == null ? '0%' : `${Math.round(event.attendanceRate * 100)}%`}</td></tr>)}</tbody></table></div>}
    </Panel>
  </div>;
}

export default function OrganizationAnalyticsSection({ tab, report, filters = { eventId: '', from: '', to: '' }, onFilterChange = () => {} }) {
  const { status: entitlementStatus, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_ANALYTICS);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (entitlementStatus !== 'ready' || !allowed) return undefined;
    let cancelled = false;
    setError('');
    const params = tab === 'checkin' ? Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) : {};
    api.get('/api/organization/reports/analytics', { params })
      .then((response) => { if (!cancelled) setData(response.data?.data || null); })
      .catch((requestError) => { if (!cancelled) setError(requestError?.response?.data?.error?.message || 'No pudimos cargar esta sección de reportes.'); });
    return () => { cancelled = true; };
  }, [entitlementStatus, allowed, retryKey, tab, filters.eventId, filters.from, filters.to]);

  if (entitlementStatus === 'loading') return <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface"><PageLoader text="Verificando acceso..." /></div>;
  if (entitlementStatus === 'error') return <PageErrorBanner message="No pudimos verificar el acceso a esta función." onRetry={retry} />;
  if (!allowed) return <LockedAnalytics />;
  if (error) return <PageErrorBanner message={error} onRetry={() => { setData(null); setRetryKey((value) => value + 1); }} />;
  if (!data) return <PageLoader text="Cargando analytics de la organización..." />;

  if (tab === 'sales') return <div className="grid gap-6 lg:grid-cols-2"><Panel title="Tendencia de ventas e ingresos" subtitle="Usa la fecha de venta registrada, no la fecha de creación del evento."><TrendsPanel trends={data.trends || []} /></Panel><Panel title="Origen de entradas" subtitle="Distribución basada en el origen persistido de cada registration."><SourceBreakdown sources={data.sources || []} /></Panel></div>;
  if (tab === 'checkin') return <AttendanceReport data={data} filters={filters} onFilterChange={onFilterChange} />;
  return <Panel title="Comparativa entre eventos" subtitle="Elegí dos eventos para comparar rendimiento real."><EventComparison events={data.events || []} /></Panel>;
}
