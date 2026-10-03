import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Building2, CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, Download, ExternalLink, MoreHorizontal, Search, ShieldCheck, TicketCheck, UserRound } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { DropdownItem, DropdownMenu } from '../components/ui/DropdownMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import PageErrorBanner from '../components/PageErrorBanner';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const PAGE_SIZE = 20;
const STATUS_META = {
  active: { label: 'Activo', className: 'border-brand-primary/35 bg-brand-primary/10 text-brand-primary' },
  draft: { label: 'Borrador', className: 'border-border-strong bg-surface-hover text-text-secondary' },
  finished: { label: 'Finalizado', className: 'border-violet-400/35 bg-violet-400/10 text-violet-300' },
  archived: { label: 'Archivado', className: 'border-border bg-surface text-text-muted' },
};
const formatNumber = (value) => new Intl.NumberFormat('es-AR').format(Number(value || 0));
const formatMoney = (value, currency = 'ARS') => value == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));
const formatMoneyBuckets = (value, currency, buckets = []) => buckets.length > 1
  ? buckets.map((bucket) => `${formatMoney(bucket.amount, bucket.currency)} ${bucket.currency}`).join(' · ')
  : formatMoney(value, currency || buckets[0]?.currency || 'ARS');
const formatDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : 'Sin fecha';
const formatDateRange = (dates) => {
  if (!dates?.startDate) return 'Sin fecha';
  if (!dates.endDate || new Date(dates.startDate).toDateString() === new Date(dates.endDate).toDateString()) return formatDate(dates.startDate);
  return `${formatDate(dates.startDate)} — ${formatDate(dates.endDate)}`;
};
const getDateParams = (range) => {
  if (range === 'all') return {};
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (range === 'month') return { dateFrom: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), dateTo: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  const boundary = new Date(now);
  boundary.setDate(boundary.getDate() + (range === 'next30' ? 30 : -30));
  return range === 'next30' ? { dateFrom: isoDate(now), dateTo: isoDate(boundary) } : { dateFrom: isoDate(boundary), dateTo: isoDate(now) };
};
const getHealth = (event) => {
  const incidents = Number(event.stats?.openIncidents || 0);
  if (incidents > 0) return { label: `${incidents} incidencia${incidents === 1 ? '' : 's'}`, dot: 'bg-danger', text: 'text-danger' };
  if (event.status === 'draft') return { label: 'En preparación', dot: 'bg-warning', text: 'text-warning' };
  if (['finished', 'archived'].includes(event.status)) return { label: 'Sin alertas', dot: 'bg-text-muted', text: 'text-text-secondary' };
  return { label: 'Operativa', dot: 'bg-brand-primary', text: 'text-brand-primary' };
};
const MetricCard = ({ icon: Icon, label, value }) => <article className="flex min-h-[112px] items-center gap-4 rounded-2xl border border-border bg-surface/75 p-4 shadow-[0_16px_42px_rgba(0,0,0,.16)] transition-colors hover:border-brand-primary/25"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-brand-primary/15 bg-brand-primary/10 text-brand-primary"><Icon size={27} strokeWidth={1.8} /></span><div className="min-w-0"><p className="text-sm text-text-secondary">{label}</p><p className="mt-1 truncate text-2xl font-black tracking-tight text-text-primary">{value}</p></div></article>;
const SelectField = ({ icon: Icon, label, value, onChange, children }) => <label className="relative block min-w-0"><span className="sr-only">{label}</span><Icon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" /><select aria-label={label} value={value} onChange={onChange} className="h-14 w-full appearance-none rounded-xl border border-border bg-background/70 pl-12 pr-10 text-sm font-medium text-text-primary outline-none transition focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15">{children}</select><ChevronRight size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-text-muted" /></label>;
const EventMark = ({ event }) => {
  const [failed, setFailed] = useState(false);
  const source = event.settings?.cover_image_url || event.settings?.coverImageUrl || event.settings?.logo_url || event.settings?.logoUrl;
  return source && !failed ? <img src={source} alt="" onError={() => setFailed(true)} className="h-12 w-12 rounded-xl border border-border object-cover" /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-brand-primary/20 bg-brand-primary/10 text-lg font-black text-brand-primary">{event.name?.trim()?.charAt(0)?.toUpperCase() || 'E'}</span>;
};
const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

export default function SuperAdminEventsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [metrics, setMetrics] = useState({});
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ search: '', organizationId: '', status: '', dateRange: 'all' });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [confirmEvent, setConfirmEvent] = useState(null);

  useEffect(() => { const timer = window.setTimeout(() => setDebouncedSearch(filters.search.trim()), 300); return () => window.clearTimeout(timer); }, [filters.search]);
  const requestParams = useMemo(() => ({ limit: PAGE_SIZE, ...(debouncedSearch ? { search: debouncedSearch } : {}), ...(filters.organizationId ? { organizationId: filters.organizationId } : {}), ...(filters.status ? { status: filters.status } : {}), ...getDateParams(filters.dateRange) }), [debouncedSearch, filters.organizationId, filters.status, filters.dateRange]);
  const loadEvents = useCallback(async (page = 1) => {
    try {
      setLoading(true); setError('');
      const response = await api.get('/api/superadmin/events', { params: { ...requestParams, page } });
      const data = response.data.data || {};
      setEvents(data.events || []); setMetrics(data.metrics || {}); setPagination(data.pagination || { page, pages: 1, total: 0 });
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos cargar la operación global.'); }
    finally { setLoading(false); }
  }, [requestParams]);
  useEffect(() => { loadEvents(1); }, [loadEvents]);
  useEffect(() => { api.get('/api/superadmin/organizations', { params: { page: 1, limit: 100 } }).then((response) => setOrganizations(response.data.data?.organizations || [])).catch(() => setOrganizations([])); }, []);
  const updateFilter = (key, value) => { setFilters((current) => ({ ...current, [key]: value })); setPagination((current) => ({ ...current, page: 1 })); };

  const exportFiltered = async () => {
    try {
      setExporting(true);
      const first = await api.get('/api/superadmin/events', { params: { ...requestParams, page: 1, limit: 100 } });
      const firstData = first.data.data || {};
      const allEvents = [...(firstData.events || [])];
      for (let page = 2; page <= Number(firstData.pagination?.pages || 1); page += 1) {
        const response = await api.get('/api/superadmin/events', { params: { ...requestParams, page, limit: 100 } });
        allEvents.push(...(response.data.data?.events || []));
      }
      const rows = [['Evento', 'Organización', 'Responsable', 'Plan', 'Inicio', 'Fin', 'Estado', 'Inscripciones', 'Recaudación confirmada', 'Moneda', 'Salud']];
      for (const event of allEvents) {
        const amounts = event.stats?.revenueByCurrency?.length ? event.stats.revenueByCurrency : [{ currency: event.stats?.currency || event.organization?.currency || 'ARS', amount: event.stats?.revenue ?? 0 }];
        for (const bucket of amounts) rows.push([event.name, event.organization?.name, event.admin?.name || event.admin?.email, event.organization?.plan?.name || 'Sin plan', event.dates?.startDate || '', event.dates?.endDate || '', STATUS_META[event.status]?.label || event.status, event.stats?.totalRegistrations || 0, bucket.amount, bucket.currency, getHealth(event).label]);
      }
      const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `eventos-superadmin-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      toast.success('Exportación preparada');
    } catch (requestError) { toast.error(requestError.response?.data?.error?.message || 'No se pudo exportar el listado.'); }
    finally { setExporting(false); }
  };
  const openOperation = async () => {
    if (!confirmEvent) return;
    try { setOpening(true); await api.post(`/api/superadmin/events/${confirmEvent.id}/open-operation`); const eventId = confirmEvent.id; setConfirmEvent(null); navigate(`/event/${eventId}`); }
    catch (requestError) { toast.error(requestError.response?.data?.error?.message || 'No se pudo abrir la operación.'); }
    finally { setOpening(false); }
  };

  return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar /><main className="relative min-w-0 flex-1 overflow-hidden px-4 py-7 md:px-6 xl:px-7"><div className="pointer-events-none absolute -right-40 -top-52 h-[520px] w-[680px] rounded-full bg-brand-primary/[0.055] blur-[110px]" /><div className="relative w-full space-y-5">
    <header className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between"><div><p className="text-xs font-black uppercase tracking-[0.18em] text-brand-primary">Superadmin</p><h1 className="mt-1 text-3xl font-black tracking-tight md:text-4xl">Todos los eventos</h1><p className="mt-1 text-base text-text-secondary">Visión global de la operación de todas las organizaciones.</p></div><Button variant="outline" onClick={exportFiltered} isLoading={exporting} loadingLabel="Exportando…" leftIcon={<Download size={18} />}>Exportar</Button></header>
    {error ? <PageErrorBanner title="No pudimos cargar los eventos" message={error} onRetry={() => loadEvents(pagination.page)} /> : null}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Métricas globales"><MetricCard icon={CalendarDays} label="Eventos activos" value={formatNumber(metrics.activeEvents)} /><MetricCard icon={Clock3} label="Próximos 30 días" value={formatNumber(metrics.upcoming30Days)} /><MetricCard icon={TicketCheck} label="Inscripciones" value={formatNumber(metrics.totalRegistrations)} /><MetricCard icon={CircleDollarSign} label="Recaudación confirmada por moneda" value={formatMoneyBuckets(metrics.confirmedRevenue, metrics.confirmedRevenueCurrency, metrics.confirmedRevenueByCurrency)} /></section>
    <section className="grid gap-3 lg:grid-cols-[1.45fr_1.1fr_.95fr_.9fr]" aria-label="Filtros"><label className="relative block"><span className="sr-only">Buscar evento, organización o responsable</span><Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" /><input value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Buscar evento, organización o responsable" className="h-14 w-full rounded-xl border border-border bg-background/70 pl-12 pr-4 text-sm text-text-primary outline-none transition placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /></label><SelectField icon={Building2} label="Organización" value={filters.organizationId} onChange={(event) => updateFilter('organizationId', event.target.value)}><option value="">Todas las organizaciones</option>{organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</SelectField><SelectField icon={ShieldCheck} label="Estado" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}><option value="">Todos los estados</option><option value="active">Activo</option><option value="draft">Borrador</option><option value="finished">Finalizado</option><option value="archived">Archivado</option></SelectField><SelectField icon={CalendarDays} label="Rango de fechas" value={filters.dateRange} onChange={(event) => updateFilter('dateRange', event.target.value)}><option value="all">Todas las fechas</option><option value="month">Este mes</option><option value="next30">Próximos 30 días</option><option value="last30">Últimos 30 días</option></SelectField></section>
    <section className="overflow-hidden rounded-2xl border border-border bg-surface/55 shadow-[0_18px_55px_rgba(0,0,0,.2)]"><div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="text-xl font-bold">Operación global</h2><span className="text-sm font-semibold text-brand-primary">{formatNumber(pagination.total)} eventos</span></div>
      {loading ? <div className="p-5"><TableSkeleton rows={5} columns={8} /></div> : events.length === 0 ? <EmptyState icon={CalendarDays} title="No hay eventos para estos filtros" message="Probá ajustar la búsqueda, la organización, el estado o el rango de fechas." /> : <div className="overflow-x-auto"><table className="w-full min-w-[1180px] text-left text-sm"><thead className="border-b border-border bg-background/40 text-xs font-semibold text-text-secondary"><tr><th className="px-4 py-3">Evento</th><th className="px-4 py-3">Organización</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Inscripciones</th><th className="px-4 py-3 text-right">Recaudación</th><th className="px-4 py-3">Salud</th><th className="px-4 py-3 text-right">Acciones</th></tr></thead><tbody className="divide-y divide-border-subtle">{events.map((event) => { const status = STATUS_META[event.status] || { label: event.status, className: 'border-border text-text-secondary' }; const health = getHealth(event); return <tr key={event.id} className="transition-colors hover:bg-brand-primary/[0.035]"><td className="px-4 py-3.5"><div className="flex min-w-[230px] items-center gap-3"><EventMark event={event} /><div className="min-w-0"><p className="max-w-[250px] truncate font-bold">{event.name}</p><p className="mt-0.5 max-w-[250px] truncate text-xs text-text-muted">{event.location?.name || event.location?.address || 'Sin ubicación informada'}</p></div></div></td><td className="px-4 py-3.5"><p className="max-w-[190px] truncate font-semibold">{event.organization?.name || 'Sin organización'}</p><p className="mt-0.5 max-w-[190px] truncate text-xs text-text-muted">{event.admin?.name || event.admin?.email || 'Sin responsable'}</p></td><td className="px-4 py-3.5"><span className="rounded-full border border-border bg-surface-hover px-2.5 py-1 text-xs font-semibold">{event.organization?.plan?.name || 'Sin plan'}</span></td><td className="whitespace-nowrap px-4 py-3.5 text-text-secondary">{formatDateRange(event.dates)}</td><td className="px-4 py-3.5"><span className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${status.className}`}><span className="h-2 w-2 rounded-full bg-current" />{status.label}</span></td><td className="px-4 py-3.5 text-right font-semibold">{formatNumber(event.stats?.totalRegistrations)}</td><td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold">{formatMoneyBuckets(event.stats?.revenue, event.stats?.currency, event.stats?.revenueByCurrency || [])}</td><td className="px-4 py-3.5"><span className={`inline-flex items-center gap-2 whitespace-nowrap font-medium ${health.text}`}><span className={`h-2.5 w-2.5 rounded-full ${health.dot}`} />{health.label}</span></td><td className="px-4 py-3.5"><div className="flex justify-end gap-2"><Button size="compact" variant="outline" onClick={() => setSelectedEvent(event)}>Ver detalle</Button><DropdownMenu trigger={<button type="button" aria-label={`Más acciones para ${event.name}`} className="grid h-10 w-10 place-items-center rounded-lg border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary"><MoreHorizontal size={19} /></button>}><DropdownItem icon={<ExternalLink size={17} />} onClick={() => setConfirmEvent(event)}>Abrir operación</DropdownItem></DropdownMenu></div></td></tr>; })}</tbody></table></div>}
      <div className="flex flex-col gap-3 border-t border-border px-5 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="flex items-center gap-2 text-xs text-text-muted"><ShieldCheck size={15} /> Abrir una operación registra el acceso en auditoría.</p>{pagination.pages > 1 ? <div className="flex items-center gap-2"><button type="button" disabled={loading || pagination.page <= 1} onClick={() => loadEvents(pagination.page - 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-border text-text-secondary disabled:opacity-30"><ChevronLeft size={17} /></button><span className="px-2 text-xs text-text-secondary">Página {pagination.page} de {pagination.pages}</span><button type="button" disabled={loading || pagination.page >= pagination.pages} onClick={() => loadEvents(pagination.page + 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-border text-text-secondary disabled:opacity-30"><ChevronRight size={17} /></button></div> : null}</div>
    </section>
  </div></main>
  <Dialog isOpen={Boolean(selectedEvent)} onClose={() => setSelectedEvent(null)} title="Detalle de soporte" description="Vista de solo lectura con información global y actividad relevante." size="full">{selectedEvent ? <div className="space-y-5"><div className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4"><EventMark event={selectedEvent} /><div><h3 className="text-xl font-black">{selectedEvent.name}</h3><p className="text-sm text-text-secondary">{selectedEvent.organization?.name || 'Sin organización'} · {selectedEvent.organization?.plan?.name || 'Sin plan'}</p></div></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{[['Estado', STATUS_META[selectedEvent.status]?.label || selectedEvent.status], ['Fechas', formatDateRange(selectedEvent.dates)], ['Inscripciones', formatNumber(selectedEvent.stats?.totalRegistrations)], ['Recaudación', formatMoneyBuckets(selectedEvent.stats?.revenue, selectedEvent.stats?.currency, selectedEvent.stats?.revenueByCurrency || [])]].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-background p-4"><p className="text-xs uppercase tracking-wider text-text-muted">{label}</p><p className="mt-2 font-bold">{value}</p></div>)}</div><div className="grid gap-3 md:grid-cols-2"><div className="rounded-xl border border-border p-4"><p className="flex items-center gap-2 font-bold"><Building2 size={17} className="text-brand-primary" /> Organización</p><p className="mt-3 text-sm">{selectedEvent.organization?.name || 'Sin organización'}</p><p className="mt-1 text-xs text-text-muted">Plan {selectedEvent.organization?.plan?.name || 'no informado'}</p></div><div className="rounded-xl border border-border p-4"><p className="flex items-center gap-2 font-bold"><UserRound size={17} className="text-brand-primary" /> Responsable</p><p className="mt-3 text-sm">{selectedEvent.admin?.name || 'Sin responsable'}</p><p className="mt-1 text-xs text-text-muted">{selectedEvent.admin?.email || 'Sin correo informado'}</p></div><div className="rounded-xl border border-border p-4"><p className="flex items-center gap-2 font-bold"><AlertTriangle size={17} className="text-brand-primary" /> Salud operativa</p><p className="mt-3 text-sm">{getHealth(selectedEvent).label}</p><p className="mt-1 text-xs text-text-muted">Calculada con estado e incidencias abiertas registradas.</p></div><div className="rounded-xl border border-border p-4"><p className="flex items-center gap-2 font-bold"><Clock3 size={17} className="text-brand-primary" /> Actividad relevante</p><p className="mt-3 text-sm">{selectedEvent.activity?.action || 'Sin actividad auditada'}</p><p className="mt-1 text-xs text-text-muted">{selectedEvent.activity?.at ? formatDate(selectedEvent.activity.at) : 'No hay registros disponibles'}</p></div></div><div className="flex justify-end"><Button variant="outline" onClick={() => setSelectedEvent(null)}>Cerrar</Button></div></div> : null}</Dialog>
  <Dialog isOpen={Boolean(confirmEvent)} onClose={() => !opening && setConfirmEvent(null)} title="Abrir operación del evento" description="Este acceso quedará registrado en la auditoría de la plataforma." size="small"><div className="space-y-5"><div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-text-secondary">Vas a entrar a <strong className="text-text-primary">{confirmEvent?.name}</strong>, perteneciente a <strong className="text-text-primary">{confirmEvent?.organization?.name}</strong>.</div><div className="flex justify-end gap-3"><Button variant="outline" disabled={opening} onClick={() => setConfirmEvent(null)}>Cancelar</Button><Button onClick={openOperation} isLoading={opening} loadingLabel="Registrando acceso…" rightIcon={<ExternalLink size={17} />}>Confirmar y abrir</Button></div></div></Dialog>
  </div>;
}
