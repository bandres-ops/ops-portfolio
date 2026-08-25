import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
const SOURCE_LABELS = { provider: 'Mercado Pago', manual: 'Manual', complimentary: 'Cortesía', other: 'Otro' };

function Panel({ title, subtitle, children }) {
  return <section className="rounded-xl border border-border bg-surface p-5"><div className="mb-5"><h2 className="font-semibold text-text-primary">{title}</h2>{subtitle && <p className="mt-1 text-xs text-text-secondary">{subtitle}</p>}</div>{children}</section>;
}

function EmptyPanel({ children = 'Todavía no hay datos suficientes.' }) {
  return <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-sm text-text-muted">{children}</div>;
}

function LockedAnalytics() {
  return <section className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center"><div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-primary/10"><Lock className="text-brand-primary" size={26} /></div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Función premium</p><h2 className="mt-2 text-xl font-bold text-text-primary">{getFeatureLabel(FEATURE_CODES.ADVANCED_ANALYTICS)}</h2><p className="mt-3 max-w-md text-sm text-text-secondary">Compará eventos, seguí tendencias y entendé la asistencia de toda tu organización con datos reales.</p><Link to="/settings/billing" className="mt-6"><Button variant="primary">Mejorar plan</Button></Link></section>;
}

function TrendsPanel({ trends }) {
  if (!trends.length) return <EmptyPanel>Necesitás movimientos registrados para mostrar tendencias.</EmptyPanel>;
  const data = trends.map((item) => ({ ...item, label: new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit' }).format(new Date(item.month)).replace('.', '') }));
  return <div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis yAxisId="left" allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis yAxisId="right" orientation="right" tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip formatter={(value, name) => [name === 'Revenue' ? formatMoney(value) : formatNumber(value), name === 'Revenue' ? 'Recaudación' : 'Entradas pagadas']} /><Line yAxisId="left" type="monotone" dataKey="paidEntries" name="Paid entries" stroke="#00E887" strokeWidth={3} dot={{ r: 3 }} /><Line yAxisId="right" type="monotone" dataKey="revenue" name="Revenue" stroke="#6B8CFF" strokeWidth={3} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>;
}

function SourceBreakdown({ sources }) {
  if (!sources.length) return <EmptyPanel>Sin registros para desglosar por origen.</EmptyPanel>;
  return <div className="space-y-3">{sources.map((source) => <div key={source.source} className="flex items-center justify-between rounded-lg bg-background px-4 py-3"><span className="text-sm text-text-secondary">{SOURCE_LABELS[source.source] || source.source}</span><span className="text-right"><strong className="block text-sm text-text-primary">{formatNumber(source.entries)} entradas</strong><span className="text-xs text-text-muted">{formatMoney(source.revenue)}</span></span></div>)}</div>;
}

function EventComparison({ events }) {
  const [firstId, setFirstId] = useState(events[0]?.eventId || '');
  const [secondId, setSecondId] = useState(events[1]?.eventId || '');
  const selected = useMemo(() => events.filter((event) => [firstId, secondId].includes(event.eventId)), [events, firstId, secondId]);
  if (events.length < 2) return <EmptyPanel>Necesitás al menos dos eventos para comparar resultados.</EmptyPanel>;
  return <div className="space-y-5"><div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento A<select value={firstId} onChange={(event) => setFirstId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label><label className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evento B<select value={secondId} onChange={(event) => setSecondId(event.target.value)} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary">{events.map((item) => <option key={item.eventId} value={item.eventId}>{item.eventName}</option>)}</select></label></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Recaudación</th><th className="pb-3 text-right">Pagadas</th><th className="pb-3 text-right">Asistencia</th><th className="pb-3 text-right">Ticket promedio</th></tr></thead><tbody>{selected.map((event) => <tr key={event.eventId} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{event.eventName}</td><td className="py-3 text-right text-text-secondary">{formatMoney(event.revenue)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.paidEntries)}</td><td className="py-3 text-right text-text-secondary">{event.attendanceRate == null ? '—' : `${Math.round(event.attendanceRate * 100)}%`}</td><td className="py-3 text-right font-semibold text-text-primary">{formatMoney(event.averageTicket)}</td></tr>)}</tbody></table></div></div>;
}

export default function OrganizationAnalyticsSection({ tab, report }) {
  const { status: entitlementStatus, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_ANALYTICS);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (entitlementStatus !== 'ready' || !allowed) return undefined;
    let cancelled = false;
    setError('');
    api.get('/api/organization/reports/analytics')
      .then((response) => { if (!cancelled) setData(response.data?.data || null); })
      .catch((requestError) => { if (!cancelled) setError(requestError?.response?.data?.error?.message || 'No pudimos cargar esta sección de reportes.'); });
    return () => { cancelled = true; };
  }, [entitlementStatus, allowed, retryKey]);

  if (entitlementStatus === 'loading') return <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface"><PageLoader text="Verificando acceso..." /></div>;
  if (entitlementStatus === 'error') return <PageErrorBanner message="No pudimos verificar el acceso a esta función." onRetry={retry} />;
  if (!allowed) return <LockedAnalytics />;
  if (error) return <PageErrorBanner message={error} onRetry={() => { setData(null); setRetryKey((value) => value + 1); }} />;
  if (!data) return <PageLoader text="Cargando analytics de la organización..." />;

  if (tab === 'sales') return <div className="grid gap-6 lg:grid-cols-2"><Panel title="Tendencia de ventas e ingresos" subtitle="Usa la fecha de venta registrada, no la fecha de creación del evento."><TrendsPanel trends={data.trends || []} /></Panel><Panel title="Origen de entradas" subtitle="Distribución basada en el origen persistido de cada registration."><SourceBreakdown sources={data.sources || []} /></Panel></div>;
  if (tab === 'checkin') return <div className="space-y-6"><div className="grid gap-4 sm:grid-cols-3"><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs uppercase tracking-wide text-text-muted">Presentes</p><p className="mt-2 text-2xl font-bold text-text-primary">{formatNumber(data.summary.checkIns)}</p></div><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs uppercase tracking-wide text-text-muted">Tasa de asistencia</p><p className="mt-2 text-2xl font-bold text-text-primary">{data.summary.attendanceRate == null ? '—' : `${Math.round(data.summary.attendanceRate * 100)}%`}</p></div><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs uppercase tracking-wide text-text-muted">Eventos analizados</p><p className="mt-2 text-2xl font-bold text-text-primary">{formatNumber(data.summary.eventCount)}</p></div></div><Panel title="Asistencia por evento" subtitle="La tasa se calcula por evento y no sumando porcentajes."><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Emitidas</th><th className="pb-3 text-right">Presentes</th><th className="pb-3 text-right">Asistencia</th></tr></thead><tbody>{data.events.map((event) => <tr key={event.eventId} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{event.eventName}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.entriesIssued)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(event.checkIns)}</td><td className="py-3 text-right font-semibold text-text-primary">{event.attendanceRate == null ? '—' : `${Math.round(event.attendanceRate * 100)}%`}</td></tr>)}</tbody></table></div></Panel></div>;
  return <Panel title="Comparativa entre eventos" subtitle="Elegí dos eventos para comparar rendimiento real."><EventComparison events={data.events || []} /></Panel>;
}
