import { useEffect, useMemo, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CalendarDays, ChevronRight, Download,
  Filter, RefreshCw, Search, ShieldCheck, Users,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Badge } from '../components/ui/Badge';
import { Loader } from '../components/ui/Loader';
import { Chip } from '../components/ui/Chip';
import { Dialog } from '../components/ui/Dialog';
import { AuditDetailDrawer } from '../components/audit/AuditDetailDrawer';
import {
  ACTION_LABELS, ENTITY_LABELS, detailsSummary, getActionIcon,
  getActionLabel, getBadgeVariant, getEntityLabel,
} from '../components/audit/auditConstants';

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
const toDateStart = (value) => (value ? `${value}T00:00:00.000Z` : '');
const toDateEnd = (value) => (value ? `${value}T23:59:59.999Z` : '');
const initials = (value = '') => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—';
const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const resultFor = (log) => {
  if (log.execution_status === 'failed') return { label: 'Fallido', dot: 'bg-red-400', text: 'text-red-300' };
  if (log.attention_reason) return { label: 'Requiere revisión', dot: 'bg-amber-400', text: 'text-amber-300' };
  return { label: 'Registrado', dot: 'bg-emerald-400', text: 'text-emerald-300' };
};

function MetricCard({ icon: Icon, label, value, previous, tone = 'green' }) {
  const tones = {
    green: 'border-emerald-400/20 bg-emerald-400/[.055] text-emerald-300',
    amber: 'border-amber-400/20 bg-amber-400/[.055] text-amber-300',
    cyan: 'border-cyan-400/20 bg-cyan-400/[.055] text-cyan-300',
    red: 'border-red-400/20 bg-red-400/[.055] text-red-300',
  };
  const hasPrevious = previous !== null && previous !== undefined;
  const change = Number(previous) > 0 ? ((Number(value || 0) - Number(previous)) / Number(previous)) * 100 : null;
  const current = Number(value || 0);
  const previousValue = hasPrevious ? Number(previous || 0) : null;
  const comparison = !hasPrevious
    ? null
    : change !== null
      ? { label: `${change > 0 ? '+' : ''}${change.toFixed(0)}%`, className: change > 0 ? 'bg-brand-primary/10 text-brand-primary' : change < 0 ? 'bg-red-400/10 text-red-300' : 'bg-surface-elevated text-text-secondary', Icon: change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : null }
      : current > 0
        ? { label: 'Nuevo', className: 'bg-brand-primary/10 text-brand-primary', Icon: ArrowUpRight }
        : { label: 'Sin cambios', className: 'bg-surface-elevated text-text-secondary', Icon: null };
  return <article className={`flex min-h-24 items-center gap-4 rounded-xl border p-4 ${tones[tone]}`}>
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-current/10"><Icon size={23} aria-hidden="true" /></span>
    <div className="min-w-0 flex-1"><p className="text-xs font-medium text-text-secondary">{label}</p><strong className="mt-1 block text-3xl font-black tabular-nums text-text-primary">{current.toLocaleString('es-AR')}</strong><p className="mt-1 text-[10px] text-text-muted">{hasPrevious ? `vs. período anterior (${previousValue.toLocaleString('es-AR')})` : 'Sin período anterior comparable'}</p></div>
    {comparison && <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-black ${comparison.className}`}>{comparison.Icon && <comparison.Icon size={12} aria-hidden="true" />}{comparison.label}</span>}
  </article>;
}

export default function AuditLogPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ eventsToday: 0, sensitiveActions: 0, activeOrganizations: 0, attentionEvents: 0 });
  const [attention, setAttention] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [facets, setFacets] = useState({ actions: [], entities: [] });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({ organizationId: '', period: '7', action: '', entity: '', eventId: '', fromDate: '', toDate: '' });

  useEffect(() => {
    const timer = window.setTimeout(() => { setPage(1); setDebouncedSearch(search.trim()); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    api.get('/api/superadmin/organizations', { params: { page: 1, limit: 100 } })
      .then((response) => setOrganizations(response.data.data?.organizations || []))
      .catch(() => setOrganizations([]));
  }, []);

  useEffect(() => {
    const refresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') setRefreshKey((value) => value + 1);
    }, 60_000);
    return () => window.clearInterval(refresh);
  }, []);

  const dateRange = useMemo(() => {
    if (filters.period === 'all') return {};
    if (filters.period === 'custom') return { from: toDateStart(filters.fromDate) || undefined, to: toDateEnd(filters.toDate) || undefined };
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - Math.max(0, Number(filters.period) - 1));
    start.setHours(0, 0, 0, 0);
    return { from: start.toISOString(), to: end.toISOString() };
  }, [filters.period, filters.fromDate, filters.toDate]);

  const baseQueryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    organizationId: filters.organizationId || undefined,
    action: filters.action || undefined,
    entity: filters.entity || undefined,
    eventId: filters.eventId || undefined,
    ...dateRange,
  }), [debouncedSearch, filters.organizationId, filters.action, filters.entity, filters.eventId, dateRange]);
  const queryParams = useMemo(() => ({ ...baseQueryParams, page, limit: 50 }), [baseQueryParams, page]);

  useEffect(() => {
    let cancelled = false;
    const fetchLogs = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await api.get('/api/superadmin/audit-logs', { params: queryParams });
        if (cancelled) return;
        const data = response.data.data || {};
        setLogs(data.logs || []);
        setSummary(data.summary || {});
        setAttention(data.attention || []);
        setFacets(data.facets || { actions: [], entities: [] });
        setPagination(data.pagination || { page: 1, limit: 50, total: 0, pages: 0 });
      } catch (requestError) {
        if (cancelled) return;
        const message = requestError.response?.data?.error?.message || 'No se pudo cargar la auditoría.';
        setError(message);
        toast.error(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchLogs();
    return () => { cancelled = true; };
  }, [queryParams, refreshKey, toast]);

  const handleFilterChange = (key) => (event) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: event.target.value }));
  };
  const clearFilter = (key) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: key === 'period' ? '7' : '' }));
  };
  const resetFilters = () => {
    setPage(1);
    setSearch('');
    setDebouncedSearch('');
    setFilters({ organizationId: '', period: '7', action: '', entity: '', eventId: '', fromDate: '', toDate: '' });
  };

  const exportLogs = async () => {
    setExporting(true);
    try {
      const rows = [];
      let exportPage = 1;
      let pages = 1;
      do {
        const response = await api.get('/api/superadmin/audit-logs', { params: { ...baseQueryParams, page: exportPage, limit: 100 } });
        rows.push(...(response.data.data?.logs || []));
        pages = response.data.data?.pagination?.pages || 1;
        exportPage += 1;
      } while (exportPage <= pages);
      const header = ['Fecha y hora', 'Actor', 'Correo', 'Rol', 'Organización', 'Acción', 'Recurso', 'Evento', 'Resultado', 'Detalle'];
      const content = [header, ...rows.map((log) => [
        formatDateTime(log.timestamp), log.user_name || 'Usuario eliminado', log.user_email || '', log.role || '',
        log.organization_name || 'Plataforma', getActionLabel(log.action), getEntityLabel(log.entity), log.event_name || '',
        resultFor(log).label, detailsSummary(log.details),
      ])].map((row) => row.map(csvCell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `auditoria-global-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`Se exportaron ${rows.length.toLocaleString('es-AR')} registros.`);
    } catch (requestError) {
      toast.error(requestError.response?.data?.error?.message || 'No se pudo exportar la auditoría.');
    } finally {
      setExporting(false);
    }
  };

  const activeFilters = [filters.organizationId, filters.action, filters.entity, filters.eventId, filters.period === 'custom' ? filters.fromDate : '', filters.period === 'custom' ? filters.toDate : ''].filter(Boolean).length;
  const periodLabel = filters.period === 'all' ? 'Todo el historial' : filters.period === 'custom' ? 'Período personalizado' : `Últimos ${filters.period} días`;
  const actionOptions = [...new Set([...Object.keys(ACTION_LABELS), ...(facets.actions || [])])].sort((left, right) => getActionLabel(left).localeCompare(getActionLabel(right), 'es'));
  const entityOptions = [...new Set([...Object.keys(ENTITY_LABELS), ...(facets.entities || [])])].sort((left, right) => getEntityLabel(left).localeCompare(getEntityLabel(right), 'es'));

  return <div className="relative flex h-screen overflow-hidden bg-background page-transition-enter">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_86%_0%,rgba(0,232,135,0.09),transparent_32%),radial-gradient(circle_at_12%_100%,rgba(0,196,140,0.06),transparent_28%)]" />
    <Sidebar />
    <main className="custom-scrollbar relative z-10 min-w-0 flex-1 overflow-y-auto p-4 md:p-6 xl:p-7">
      <header className="mb-5 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div><p className="mb-1 text-[11px] font-black uppercase tracking-[0.2em] text-brand-primary">Superadmin</p><h1 className="text-3xl font-black tracking-tight text-text-primary">Auditoría global</h1><p className="mt-1 text-sm text-text-secondary">Trazabilidad de las acciones administrativas y operativas de toda la plataforma.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportLogs} disabled={exporting || loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-primary bg-brand-primary/[.07] px-4 text-xs font-bold text-brand-primary transition hover:bg-brand-primary hover:text-black disabled:cursor-not-allowed disabled:opacity-50"><Download size={17} aria-hidden="true" />{exporting ? 'Exportando…' : 'Exportar registro'}</button>
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-xs font-bold text-text-primary transition hover:border-brand-primary disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} aria-hidden="true" />{loading ? 'Actualizando…' : 'Actualizar'}</button>
        </div>
      </header>

      <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

      <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de auditoría">
        <MetricCard icon={CalendarDays} label="Eventos del período" value={summary.eventsToday} previous={summary.previous?.eventsToday} />
        <MetricCard icon={AlertTriangle} label="Acciones sensibles" value={summary.sensitiveActions} previous={summary.previous?.sensitiveActions} tone="amber" />
        <MetricCard icon={Users} label="Organizaciones con actividad" value={summary.activeOrganizations} previous={summary.previous?.activeOrganizations} tone="cyan" />
        <MetricCard icon={ShieldCheck} label="Alertas detectadas" value={summary.attentionEvents} previous={summary.previous?.attentionEvents} tone="red" />
      </section>

      <section className="mb-4 rounded-xl border border-border bg-surface/70 p-3">
        <div className="grid gap-2 lg:grid-cols-[minmax(260px,1.7fr)_minmax(210px,.9fr)_minmax(180px,.7fr)_auto]">
          <label className="relative"><span className="sr-only">Buscar en la auditoría</span><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar usuario, acción, organización o recurso" className="h-11 w-full rounded-lg border border-border bg-background pl-10 pr-3 text-sm text-text-primary outline-none transition placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15" /></label>
          <label><span className="sr-only">Organización</span><select value={filters.organizationId} onChange={handleFilterChange('organizationId')} className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm font-medium text-text-primary outline-none focus:border-brand-primary"><option value="">Todas las organizaciones</option>{organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>
          <label><span className="sr-only">Período</span><select value={filters.period} onChange={handleFilterChange('period')} className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm font-medium text-text-primary outline-none focus:border-brand-primary"><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="all">Todo el historial</option><option value="custom">Personalizado</option></select></label>
          <button type="button" onClick={() => setIsFiltersOpen(true)} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${activeFilters ? 'border-brand-primary/40 bg-brand-primary/10 text-brand-primary' : 'border-border bg-background text-text-primary hover:border-brand-primary'}`}><Filter size={17} aria-hidden="true" />Más filtros{activeFilters > 0 ? ` (${activeFilters})` : ''}</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Chip onRemove={filters.period === '7' ? undefined : () => clearFilter('period')}>{periodLabel}</Chip>
          {filters.organizationId && <Chip onRemove={() => clearFilter('organizationId')}>{organizations.find((item) => item.id === filters.organizationId)?.name || 'Organización'}</Chip>}
          {filters.action && <Chip onRemove={() => clearFilter('action')}>{getActionLabel(filters.action)}</Chip>}
          {filters.entity && <Chip onRemove={() => clearFilter('entity')}>{getEntityLabel(filters.entity)}</Chip>}
          {activeFilters > 0 && <button type="button" onClick={resetFilters} className="ml-auto min-h-9 px-2 text-xs font-bold text-text-secondary hover:text-brand-primary">Limpiar filtros</button>}
        </div>
      </section>

      <section className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <article className="overflow-hidden rounded-xl border border-border bg-surface/70">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3"><h2 className="text-base font-bold text-text-primary">Registro de actividad</h2><span className="text-xs font-bold text-brand-primary">{pagination.total.toLocaleString('es-AR')} eventos</span></div>
          <div className="overflow-x-auto">
            {loading && logs.length === 0 ? <div className="grid min-h-[420px] place-items-center"><div className="text-center"><Loader className="mx-auto mb-3 h-12 w-12" /><p className="text-sm font-bold text-text-primary">Cargando auditoría…</p><p className="mt-1 text-xs text-text-muted">Consolidando acciones de la plataforma.</p></div></div> : logs.length === 0 ? <div className="grid min-h-[360px] place-items-center px-4 text-center"><div><Search className="mx-auto mb-3 text-text-muted" size={30} /><h3 className="font-bold text-text-primary">No se encontraron registros</h3><p className="mt-1 text-sm text-text-secondary">Probá cambiar los filtros o ampliar el período.</p><button type="button" onClick={resetFilters} className="mt-3 text-xs font-bold text-brand-primary hover:underline">Limpiar filtros</button></div></div> : <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-background/35 text-[10px] uppercase tracking-wide text-text-muted"><tr><th className="px-4 py-3">Fecha y hora</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Organización</th><th className="px-4 py-3">Acción</th><th className="px-4 py-3">Recurso</th><th className="px-4 py-3">Resultado</th><th className="px-4 py-3">Detalle</th><th className="px-3 py-3"><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody className="divide-y divide-border-subtle">{logs.map((log) => { const ActionIcon = getActionIcon(log.action); const result = resultFor(log); return <tr key={log.id} className="group transition-colors hover:bg-white/[.025]"><td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-text-secondary">{formatDateTime(log.timestamp)}</td><td className="px-4 py-3"><div className="flex items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-emerald-400/20 bg-emerald-400/10 text-[10px] font-black text-emerald-300">{initials(log.user_name || log.user_email)}</span><span className="min-w-0"><strong className="block max-w-40 truncate text-xs text-text-primary">{log.user_name || 'Usuario eliminado'}</strong><small className="block capitalize text-[10px] text-text-muted">{log.role || 'Sistema'}</small></span></div></td><td className="px-4 py-3"><span className="flex items-center gap-2 text-text-primary"><Building2 size={14} className="text-text-muted" aria-hidden="true" />{log.organization_name || 'Plataforma'}</span></td><td className="px-4 py-3"><Badge variant={getBadgeVariant(log.action)} className="inline-flex w-max items-center gap-1.5"><ActionIcon size={12} aria-hidden="true" />{getActionLabel(log.action)}</Badge></td><td className="px-4 py-3"><strong className="block max-w-40 truncate font-semibold text-text-primary">{log.event_name || getEntityLabel(log.entity)}</strong><small className="text-[10px] text-text-muted">{getEntityLabel(log.entity)}</small></td><td className={`whitespace-nowrap px-4 py-3 font-bold ${result.text}`}><span className={`mr-2 inline-block h-2 w-2 rounded-full ${result.dot}`} />{result.label}</td><td className="max-w-56 truncate px-4 py-3 text-text-secondary" title={detailsSummary(log.details)}>{detailsSummary(log.details)}</td><td className="px-3 py-3 text-right"><button type="button" onClick={() => setSelectedLog(log)} className="grid h-9 w-9 place-items-center rounded-lg border border-transparent text-text-muted transition hover:border-border hover:bg-background hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" aria-label={`Ver detalle de ${getActionLabel(log.action)}`}><span className="text-lg leading-none">•••</span></button></td></tr>; })}</tbody>
            </table>}
          </div>
          {!loading && logs.length > 0 && <footer className="flex flex-col items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 text-xs text-text-secondary sm:flex-row"><span>Mostrando {logs.length.toLocaleString('es-AR')} de {pagination.total.toLocaleString('es-AR')} registros</span><div className="flex items-center gap-3"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} className="min-h-9 rounded-lg border border-border px-3 font-bold text-text-primary hover:border-brand-primary disabled:cursor-not-allowed disabled:opacity-40">Anterior</button><span className="font-bold text-text-primary">{page} / {Math.max(1, pagination.pages)}</span><button type="button" onClick={() => setPage((current) => current + 1)} disabled={page >= pagination.pages} className="min-h-9 rounded-lg border border-border px-3 font-bold text-text-primary hover:border-brand-primary disabled:cursor-not-allowed disabled:opacity-40">Siguiente</button></div></footer>}
        </article>

        <aside className="rounded-xl border border-border bg-surface/70 p-3.5 2xl:sticky 2xl:top-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-base font-bold text-text-primary">Actividad que requiere atención</h2><span className="rounded-full bg-red-400/10 px-2 py-1 text-[10px] font-black text-red-300">{summary.attentionEvents || 0}</span></div><p className="mb-3 text-xs leading-5 text-text-muted">Solo incluye fallos o acciones de alto impacto que conviene validar.</p><div className="space-y-3">{attention.slice(0, 3).map((log) => <article key={log.id} className="rounded-xl border border-border bg-background/50 p-3.5"><div className="flex gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-400/10 text-amber-300"><AlertTriangle size={20} aria-hidden="true" /></span><div className="min-w-0"><strong className="block text-sm text-text-primary">{getActionLabel(log.action)}</strong><p className="mt-1 truncate text-xs text-text-secondary">{log.user_name || 'Sistema'} · {log.organization_name || 'Plataforma'}</p><p className="mt-0.5 text-[10px] text-text-muted">{formatDateTime(log.timestamp)}</p></div></div><p className="mt-3 text-xs font-semibold leading-5 text-amber-200">{log.attention_reason}</p><button type="button" onClick={() => setSelectedLog(log)} className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-brand-primary/50 text-xs font-bold text-text-primary transition hover:bg-brand-primary/10">Ver detalle <ChevronRight size={14} aria-hidden="true" /></button></article>)}{!attention.length && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.05] px-4 py-8 text-center"><ShieldCheck className="mx-auto text-emerald-300" size={28} /><p className="mt-3 text-sm font-bold text-emerald-300">Sin alertas pendientes</p><p className="mt-1 text-xs text-text-secondary">No hay fallos ni acciones de alto impacto en este período.</p></div>}</div></aside>
      </section>

      <footer className="mt-4 flex flex-col justify-between gap-2 border-t border-border-subtle py-4 text-xs text-text-muted sm:flex-row"><span className="flex items-center gap-2"><ShieldCheck size={16} className="text-brand-primary" aria-hidden="true" />Los registros se conservan y no pueden modificarse.</span><span>Identifikte · Transparencia para una operación confiable.</span></footer>
    </main>

    <Dialog isOpen={isFiltersOpen} onClose={() => setIsFiltersOpen(false)} title="Más filtros" description="Refiná el registro por acción, recurso, evento o fechas." size="drawer">
      <div className="space-y-5">
        <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-text-secondary">Acción</span><select value={filters.action} onChange={handleFilterChange('action')} className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none focus:border-brand-primary"><option value="">Todas las acciones</option>{actionOptions.map((action) => <option key={action} value={action}>{getActionLabel(action)}</option>)}</select></label>
        <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-text-secondary">Recurso</span><select value={filters.entity} onChange={handleFilterChange('entity')} className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none focus:border-brand-primary"><option value="">Todos los recursos</option>{entityOptions.map((entity) => <option key={entity} value={entity}>{getEntityLabel(entity)}</option>)}</select></label>
        <label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-text-secondary">ID del evento</span><input value={filters.eventId} onChange={handleFilterChange('eventId')} placeholder="UUID del evento" className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none placeholder:text-text-muted focus:border-brand-primary" /></label>
        <div className="grid grid-cols-2 gap-3"><label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-text-secondary">Desde</span><input type="date" value={filters.fromDate} onChange={(event) => { setPage(1); setFilters((current) => ({ ...current, period: 'custom', fromDate: event.target.value })); }} className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none focus:border-brand-primary" /></label><label className="block space-y-2"><span className="text-xs font-bold uppercase tracking-wide text-text-secondary">Hasta</span><input type="date" value={filters.toDate} onChange={(event) => { setPage(1); setFilters((current) => ({ ...current, period: 'custom', toDate: event.target.value })); }} className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary outline-none focus:border-brand-primary" /></label></div>
        <div className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-5"><button type="button" onClick={resetFilters} className="min-h-11 rounded-lg border border-border text-sm font-bold text-text-primary hover:border-brand-primary">Limpiar</button><button type="button" onClick={() => setIsFiltersOpen(false)} className="min-h-11 rounded-lg bg-brand-primary text-sm font-black text-black hover:brightness-110">Aplicar filtros</button></div>
      </div>
    </Dialog>

    <AuditDetailDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />
  </div>;
}
