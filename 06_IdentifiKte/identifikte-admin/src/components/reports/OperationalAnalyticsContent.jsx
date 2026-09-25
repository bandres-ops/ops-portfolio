import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, ClipboardList, Download, FileText, Map, MapPin, MessageSquare, RadioTower, RefreshCw, Route, Settings2, Users, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { PageLoader } from '../ui/PageLoader';
import PageErrorBanner from '../PageErrorBanner';

const numberFormat = new Intl.NumberFormat('es-AR');
const reportTabs = [{ id: 'summary', label: 'Resumen', icon: FileText }, { id: 'sales', label: 'Finanzas', icon: ClipboardList }, { id: 'checkin', label: 'Asistencia', icon: UsersRound }, { id: 'operations', label: 'Operación', icon: Map }, { id: 'post-event', label: 'Cierre', icon: CheckCircle2 }];
const count = (value) => numberFormat.format(Number(value || 0));
const eventDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(new Date(value)) : 'fecha a confirmar';

function StatusPill({ upcoming }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${upcoming ? 'border-sky-400/30 bg-sky-400/10 text-sky-200' : 'border-brand-primary/30 bg-brand-primary/10 text-brand-primary'}`}><span className={`h-1.5 w-1.5 rounded-full ${upcoming ? 'bg-sky-300' : 'bg-brand-primary'}`} />{upcoming ? 'Preparación' : 'En curso'}</span>;
}

function MetricCard({ icon: Icon, label, value, detail, tone = 'brand', onClick }) {
  const tones = { brand: 'bg-brand-primary/10 text-brand-primary', cyan: 'bg-cyan-400/10 text-cyan-300', danger: 'bg-danger/10 text-danger' };
  return <button type="button" onClick={onClick} className="group min-h-[114px] rounded-xl border border-border bg-surface p-4 text-left transition hover:border-brand-primary/50 hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-brand-primary/60"><div className="flex items-start gap-3"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}><Icon size={22} /></span><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-text-secondary">{label}</p><ChevronRight size={17} className="text-text-muted transition-transform group-hover:translate-x-0.5" /></div><p className="mt-1 text-3xl font-bold leading-none text-text-primary">{value}</p><p className="mt-2 text-xs text-text-secondary">{detail}</p></div></div></button>;
}

function PreparationRow({ icon: Icon, title, value, tone = 'success', onClick }) {
  const color = tone === 'warning' ? 'bg-warning/15 text-warning' : 'bg-brand-primary/15 text-brand-primary';
  return <button type="button" onClick={onClick} className="grid w-full grid-cols-[28px_minmax(0,1fr)_auto_20px] items-center gap-3 border-t border-border-subtle px-1 py-3 text-left transition first:border-t-0 hover:bg-surface-hover/60"><span className={`flex h-7 w-7 items-center justify-center rounded-full ${color}`}><Icon size={16} /></span><span className="text-sm font-medium text-text-primary">{title}</span><span className={tone === 'warning' ? 'text-sm font-semibold text-warning' : 'text-sm font-semibold text-brand-primary'}>{value}</span><ChevronRight size={16} className="text-text-muted" /></button>;
}

function DetailRow({ icon: Icon, label, value, tone = 'default', onClick }) {
  return <button type="button" onClick={onClick} className="grid w-full grid-cols-[28px_minmax(0,1fr)_auto_20px] items-center gap-3 border-t border-border-subtle px-4 py-3 text-left transition first:border-t-0 hover:bg-surface-hover"><Icon size={18} className={tone === 'danger' ? 'text-danger' : 'text-brand-primary'} /><span className="text-sm font-medium text-text-primary">{label}</span><span className="text-sm text-text-secondary">{value}</span><ChevronRight size={17} className="text-text-muted" /></button>;
}

export default function OperationalAnalyticsContent({ eventId, onReportTabChange }) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [overview, setOverview] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [summaryResult, overviewResult, routesResult, vehiclesResult] = await Promise.allSettled([api.get(`/api/events/${eventId}/operational-summary`), api.get(`/api/events/${eventId}/operations/overview`), api.get(`/api/events/${eventId}/operations/routes`), api.get(`/api/events/${eventId}/operations/vehicles`)]);
      if (summaryResult.status !== 'fulfilled') throw summaryResult.reason;
      const payload = summaryResult.value.data?.data || {};
      const resolvedSummary = payload.mode === 'SNAPSHOT' ? { state: 'FINAL', event: payload.snapshot?.payload?.event || payload.event, ...(payload.snapshot?.payload?.summary || {}) } : payload.mode === 'LIVE' ? payload.live : payload;
      setSummary(resolvedSummary);
      setOverview(overviewResult.status === 'fulfilled' ? overviewResult.value.data?.data || null : null);
      setRoutes(routesResult.status === 'fulfilled' ? routesResult.value.data?.data?.items || [] : []);
      setVehicles(vehiclesResult.status === 'fulfilled' ? vehiclesResult.value.data?.data?.items || [] : []);
      setLastUpdated(new Date());
    } catch (requestError) { setError(requestError.response?.data?.error?.message || requestError.response?.data?.message || 'No pudimos cargar la operación del evento.'); }
    finally { setLoading(false); }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);
  const metrics = useMemo(() => {
    const current = summary || {}; const live = overview || {};
    const staff = Number(live.staff?.total ?? current.staff?.staffCountExpected ?? 0);
    const checkpoints = Number(live.checkpoints?.total ?? current.checkpoints?.requiredTotal ?? 0);
    const activeRoutes = routes.filter((item) => ['ACTIVE', 'DRAFT'].includes(item.status)).length || Number(current.routes?.total || 0);
    const unresolved = (Number(live.incidents?.open || 0) + Number(live.incidents?.in_progress || 0)) || Number(current.incidents?.unresolved || 0);
    return { staff, checkpoints, activeRoutes, unresolved };
  }, [overview, routes, summary]);

  if (loading) return <PageLoader text="Cargando operación…" detail="Consultando el estado real del evento." variant="chart" />;
  if (error && !summary) return <PageErrorBanner message={error} onRetry={load} />;
  const event = summary?.event || overview?.event || {};
  const upcoming = summary?.state === 'UPCOMING' || event?.status === 'draft' || event?.status === 'published';
  const currentIncidents = overview?.incidents?.recent || [];
  const staffReady = metrics.staff > 0; const checkpointsReady = metrics.checkpoints > 0; const routesReady = metrics.activeRoutes > 0;
  const message = upcoming ? `El evento comienza el ${eventDate(event.startDate || event.start_date)} · la operación estará disponible al iniciar.` : 'La información se actualiza con la actividad registrada durante el evento.';

  return <section className="mx-auto max-w-[1400px] space-y-4 pb-8" aria-labelledby="event-report-title">
    <header className="flex flex-col gap-5 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between"><div><h1 id="event-report-title" className="text-3xl font-bold tracking-[-0.035em] text-text-primary sm:text-4xl">Reporte del evento</h1><p className="mt-1 text-base text-text-secondary">Seguimiento operativo y financiero de {event.name || 'este evento'}.</p></div><div className="flex flex-wrap items-center gap-2"><label className="relative"><CalendarDays size={16} className="pointer-events-none absolute left-3 top-3 text-text-secondary" /><select aria-label="Período del reporte" className="h-11 appearance-none rounded-lg border border-border bg-surface pl-9 pr-9 text-sm font-semibold text-text-primary outline-none focus:border-brand-primary"><option>Todo el evento</option></select><ChevronDown size={15} className="pointer-events-none absolute right-3 top-3.5 text-text-secondary" /></label><a href={`/api/events/${eventId}/operational-summary/export`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-text-primary transition hover:border-brand-primary"><Download size={17} />Exportar</a><Button onClick={load} className="h-11"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} />Actualizar</Button></div></header>
    <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones de reporte del evento">{reportTabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => onReportTabChange?.(id)} className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition ${id === 'operations' ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><Icon size={18} />{label}</button>)}</nav>
    {error && <PageErrorBanner message={error} onRetry={load} />}
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface px-5 py-4 lg:flex-row lg:items-center lg:justify-between"><div className="flex items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><Settings2 size={28} /></span><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold text-text-primary">Operación del evento</h2><StatusPill upcoming={upcoming} /></div><p className="mt-1 text-sm text-text-secondary">{message}</p></div></div><button type="button" onClick={() => navigate(`/event/${eventId}/operations`)} className="inline-flex items-center justify-center gap-2 border-l border-border pl-4 text-sm font-semibold text-brand-primary hover:underline"><RadioTower size={18} />Abrir operación en vivo<ChevronRight size={17} /></button></section>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={Users} label="Staff asignado" value={count(metrics.staff)} detail={staffReady ? 'Personas configuradas' : 'Sin equipo asignado'} onClick={() => navigate(`/event/${eventId}/staff`)} /><MetricCard icon={MapPin} label="Checkpoints" value={count(metrics.checkpoints)} detail={checkpointsReady ? 'Puntos configurados' : 'Sin puntos configurados'} tone="cyan" onClick={() => navigate(`/event/${eventId}/operations/map?panel=checkpoints`)} /><MetricCard icon={Route} label="Rutas activas" value={count(metrics.activeRoutes)} detail={routesReady ? 'Recorridos listos' : 'Sin recorridos configurados'} onClick={() => navigate(`/event/${eventId}/operations/routes`)} /><MetricCard icon={AlertTriangle} label="Incidencias abiertas" value={count(metrics.unresolved)} detail={metrics.unresolved ? 'Requieren seguimiento' : 'Sin incidencias'} tone="danger" onClick={() => navigate(`/event/${eventId}/operations/incidents`)} /></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]"><section className="rounded-xl border border-border bg-surface p-4"><div className="flex items-start gap-3 border-b border-border-subtle pb-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300"><ClipboardList size={20} /></span><div><h2 className="text-lg font-bold text-text-primary">Preparación operativa</h2><p className="mt-0.5 text-sm text-text-secondary">Revisá los componentes clave para el inicio del evento.</p></div></div><div className="mt-1"><PreparationRow icon={CheckCircle2} title="Equipo asignado" value={staffReady ? `${count(metrics.staff)} personas asignadas` : 'Pendiente de asignación'} tone={staffReady ? 'success' : 'warning'} onClick={() => navigate(`/event/${eventId}/staff`)} /><PreparationRow icon={CheckCircle2} title="Checkpoints configurados" value={checkpointsReady ? `${count(metrics.checkpoints)} puntos listos` : 'Pendiente de configuración'} tone={checkpointsReady ? 'success' : 'warning'} onClick={() => navigate(`/event/${eventId}/operations/map?panel=checkpoints`)} /><PreparationRow icon={CheckCircle2} title="Rutas verificadas" value={routesReady ? `${count(metrics.activeRoutes)} recorridos listos` : 'Pendiente de configuración'} tone={routesReady ? 'success' : 'warning'} onClick={() => navigate(`/event/${eventId}/operations/routes`)} /><PreparationRow icon={metrics.unresolved ? AlertTriangle : CheckCircle2} title="Alertas e incidencias" value={metrics.unresolved ? `${count(metrics.unresolved)} pendientes` : 'Sin pendientes'} tone={metrics.unresolved ? 'warning' : 'success'} onClick={() => navigate(`/event/${eventId}/operations/incidents`)} /></div></section>
      <section className="rounded-xl border border-border bg-surface p-4"><div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300"><MessageSquare size={20} /></span><div><h2 className="text-lg font-bold text-text-primary">Atención operativa</h2><p className="mt-0.5 text-sm text-text-secondary">Incidencias y novedades registradas en la operación.</p></div></div>{currentIncidents.length ? <div className="mt-5 space-y-2">{currentIncidents.slice(0, 3).map((incident) => <button type="button" key={incident.id} onClick={() => navigate(`/event/${eventId}/operations/incidents?incidentId=${incident.id}`)} className="flex w-full items-center gap-3 rounded-lg border border-border-subtle p-3 text-left hover:bg-surface-hover"><AlertTriangle size={18} className={incident.severity === 'CRITICAL' ? 'text-danger' : 'text-warning'} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{incident.title || 'Incidencia operativa'}</span><span className="block truncate text-xs text-text-secondary">{incident.assigned_staff_name || 'Sin asignar'}</span></span><ChevronRight size={16} className="text-text-muted" /></button>)}</div> : <div className="flex min-h-48 flex-col items-center justify-center px-5 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-text-muted/50 text-text-muted"><MessageSquare size={22} /></span><p className="mt-4 font-bold text-text-primary">Aún no hay novedades</p><p className="mt-1 max-w-xs text-sm text-text-secondary">Las incidencias reportadas durante el evento aparecerán aquí.</p></div>}</section></div>
    <section className="overflow-hidden rounded-xl border border-border bg-surface"><div className="flex items-start gap-3 px-5 py-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><ClipboardList size={20} /></span><div><h2 className="text-lg font-bold text-text-primary">Detalle operativo</h2><p className="mt-0.5 text-sm text-text-secondary">Accedé a la información detallada de cada componente de la operación.</p></div></div><DetailRow icon={Users} label="Personal" value={`${count(metrics.staff)} asignados`} onClick={() => navigate(`/event/${eventId}/staff`)} /><DetailRow icon={Route} label="Recorridos y vehículos" value={`${count(metrics.activeRoutes)} rutas · ${count(vehicles.length)} vehículos`} onClick={() => navigate(`/event/${eventId}/operations/routes`)} /><DetailRow icon={AlertTriangle} label="Incidencias" value={`${count(metrics.unresolved)} abiertas`} tone="danger" onClick={() => navigate(`/event/${eventId}/operations/incidents`)} /></section>
    {lastUpdated && <p className="text-right text-xs text-text-muted">Actualizado {lastUpdated.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</p>}
  </section>;
}
