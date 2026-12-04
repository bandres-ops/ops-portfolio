import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import CreateEventModal from '../components/superadmin/CreateEventModal';
import EditEventModal from '../components/superadmin/EditEventModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/PageLoader';
import { ReportSelect } from '../components/ui/ReportSelect';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { PageHeader } from '../components/ui/PageHeader';
import { getOrganizationDashboardMetrics, formatDashboardRevenue } from '../utils/organizationDashboard';

const STATUS_META = {
  active: { label: 'Activo', className: 'border-brand-primary/25 bg-brand-primary/10 text-brand-primary', dot: 'bg-brand-primary' },
  draft: { label: 'Borrador', className: 'border-warning/25 bg-warning/10 text-warning', dot: 'bg-warning' },
  finished: { label: 'Finalizado', className: 'border-info/25 bg-info/10 text-info', dot: 'bg-info' },
  archived: { label: 'Archivado', className: 'border-border bg-surface-hover text-text-secondary', dot: 'bg-text-muted' },
};

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Activos' },
  { id: 'draft', label: 'Borradores' },
  { id: 'finished', label: 'Finalizados' },
];

const dateValue = (date) => {
  const value = new Date(date).getTime();
  return Number.isNaN(value) ? 0 : value;
};

const formatEventDate = (date) => {
  if (!date) return 'Fecha a confirmar';
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date));
};
const formatActivityDate = (date) => date && !Number.isNaN(Date.parse(date))
  ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(date))
  : 'Sin actividad registrada';

function EventStatus({ status, onChange, disabled = false }) {
  const meta = STATUS_META[status] || STATUS_META.draft;
  if (onChange) {
    return <ReportSelect
      label="Cambiar estado del evento"
      value={status}
      onChange={onChange}
      options={Object.entries(STATUS_META).map(([value, item]) => ({ value, label: item.label, dotClassName: item.dot }))}
      className="min-w-36"
      disabled={disabled}
    />;
  }
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${meta.className}`}>
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function EventMark({ event, size = 'md' }) {
  const logoUrl = event.settings?.logo_url || event.settings?.logoUrl;
  const [imageFailed, setImageFailed] = useState(false);
  const dims = size === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
  const glyph = size === 'lg' ? 24 : 21;

  if (logoUrl && !imageFailed) {
    return (
      <img
        src={logoUrl}
        alt={`Logo de ${event.name}`}
        className={`${dims} shrink-0 rounded-lg border border-white/10 bg-surface-hover object-cover`}
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <div className={`flex ${dims} shrink-0 items-center justify-center rounded-lg border border-brand-primary/15 bg-brand-primary/10 text-brand-primary`}>
      <CalendarDays size={glyph} strokeWidth={1.7} aria-hidden="true" />
    </div>
  );
}

function EventActionsMenu({ event, canApprove, onEdit, onApprove, onDelete }) {
  return (
    <DropdownMenu
      align="right"
      trigger={
        <button
          type="button"
          aria-label={`Más acciones para ${event.name}`}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      }
    >
      {canApprove && <DropdownItem icon={<Check size={16} />} onClick={() => onApprove(event.id)}>Aprobar y activar</DropdownItem>}
      <DropdownItem icon={<Pencil size={16} />} onClick={() => onEdit(event)}>Editar evento</DropdownItem>
      <DropdownItem icon={<Trash2 size={16} />} onClick={() => onDelete(event)}>Eliminar evento</DropdownItem>
    </DropdownMenu>
  );
}

function EventRow({ event, user, onEdit, onManage, onApprove, onDelete, onStatusChange, statusSaving }) {
  const canApprove = user?.accessScope === 'superadmin' && event.status === 'draft';

  return (
    <tr className="border-b border-border-subtle last:border-b-0 transition-colors hover:bg-surface-hover/60">
      <td className="px-6 py-5">
        <div className="flex min-w-[220px] items-center gap-3.5">
          <EventMark event={event} />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight text-text-primary">{event.name}</p>
            <p className="mt-1 truncate text-xs text-text-secondary">{event.organization?.name || event.admin?.name || 'Organización'}</p>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-6 py-5 text-sm text-text-secondary">{formatEventDate(event.dates?.startDate)}</td>
      <td className="whitespace-nowrap px-6 py-5"><EventStatus status={event.status} disabled={statusSaving} onChange={(status) => onStatusChange(event, status)} /></td>
      <td className="table-number whitespace-nowrap px-6 py-5 text-[15px] font-semibold text-text-primary">{(event.stats?.totalRegistrations || 0).toLocaleString('es-AR')}</td>
      <td className="whitespace-nowrap px-6 py-5 text-sm text-text-secondary">{formatActivityDate(event.activity?.at)}</td>
      <td className="whitespace-nowrap px-6 py-5">
        {Number(event.stats?.openIncidents || 0) > 0
          ? <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning"><span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />{event.stats.openIncidents} {event.stats.openIncidents === 1 ? 'incidente' : 'incidentes'}</span>
          : <span className="text-sm text-text-muted">Sin alertas</span>}
      </td>
      <td className="px-6 py-5">
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="compact" rightIcon={<ChevronRight size={15} aria-hidden="true" />} onClick={() => onManage(event.id)}>
            Gestionar
          </Button>
          <EventActionsMenu event={event} canApprove={canApprove} onEdit={onEdit} onApprove={onApprove} onDelete={onDelete} />
        </div>
      </td>
    </tr>
  );
}

function EventMobileCard({ event, user, onEdit, onManage, onApprove, onDelete, onStatusChange, statusSaving }) {
  const canApprove = user?.accessScope === 'superadmin' && event.status === 'draft';
  const incidents = Number(event.stats?.openIncidents || 0);
  return (
    <article className="border-b border-border-subtle p-5 last:border-b-0">
      <div className="flex items-start gap-3.5">
        <EventMark event={event} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] font-semibold leading-tight text-text-primary">{event.name}</p>
          <p className="mt-1 truncate text-xs text-text-secondary">{event.organization?.name || event.admin?.name || 'Organización'}</p>
        </div>
        <EventActionsMenu event={event} canApprove={canApprove} onEdit={onEdit} onApprove={onApprove} onDelete={onDelete} />
      </div>
      <div className="mt-4"><EventStatus status={event.status} disabled={statusSaving} onChange={(status) => onStatusChange(event, status)} /></div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 text-xs">
        <div><dt className="text-text-muted">Fecha</dt><dd className="mt-1 font-medium text-text-primary">{formatEventDate(event.dates?.startDate)}</dd></div>
        <div><dt className="text-text-muted">Inscripciones</dt><dd className="table-number mt-1 text-sm font-semibold text-text-primary">{(event.stats?.totalRegistrations || 0).toLocaleString('es-AR')}</dd></div>
        <div><dt className="text-text-muted">Último movimiento</dt><dd className="mt-1 font-medium text-text-primary">{formatActivityDate(event.activity?.at)}</dd></div>
        <div><dt className="text-text-muted">Atención</dt><dd className={`mt-1 font-medium ${incidents ? 'text-warning' : 'text-text-primary'}`}>{incidents ? `${incidents} incidente${incidents === 1 ? '' : 's'} abierto${incidents === 1 ? '' : 's'}` : 'Sin alertas abiertas'}</dd></div>
      </dl>
      <Button variant="outline" className="mt-5 w-full" rightIcon={<ChevronRight size={16} aria-hidden="true" />} onClick={() => onManage(event.id)}>Gestionar evento</Button>
    </article>
  );
}

export default function SuperAdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('recent');
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [statusSavingId, setStatusSavingId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(false);

  const displayedEvents = useMemo(() => {
    const filtered = events.filter((event) => {
      if (eventFilter === 'active') return event.status === 'active';
      if (eventFilter === 'draft') return event.status === 'draft';
      if (eventFilter === 'finished') return ['finished', 'archived'].includes(event.status);
      return true;
    });

    return [...filtered].sort((first, second) => {
      const firstDate = dateValue(first.dates?.startDate || first.createdAt);
      const secondDate = dateValue(second.dates?.startDate || second.createdAt);
      if (sortOrder === 'recent') return secondDate - firstDate;
      const now = Date.now();
      const firstUpcoming = firstDate >= now;
      const secondUpcoming = secondDate >= now;
      if (firstUpcoming !== secondUpcoming) return firstUpcoming ? -1 : 1;
      return firstUpcoming ? firstDate - secondDate : secondDate - firstDate;
    });
  }, [events, eventFilter, sortOrder]);

  useEffect(() => {
    if (searchParams.get('action') === 'create-event') {
      setIsCreateOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadData = useCallback(async () => {
    setPageError('');
    setLoading(true);
    try {
      const eventsRes = await api.get('/api/superadmin/events', { params: { search: search.trim() || undefined, limit: 20 } });
      const data = eventsRes.data.data;
      setEvents(data.events || []);
      setMetrics(getOrganizationDashboardMetrics(data.metrics));
    } catch (error) {
      const message = error.response?.data?.error?.message || 'No se pudieron cargar los eventos.';
      setPageError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => { void loadData(); }, [loadData]);

  const handleApproveEvent = async (eventId) => {
    try {
      await api.patch(`/api/superadmin/events/${eventId}`, { status: 'active' });
      toast.success('Evento aprobado y activado correctamente.');
      loadData();
    } catch (error) {
      toast.error(error.response?.data?.error?.message || 'Error al aprobar el evento.');
    }
  };

  const handleStatusChange = async (event, status) => {
    if (!status || status === event.status) return;
    setStatusSavingId(event.id);
    try {
      await api.patch(`/api/superadmin/events/${event.id}`, { status });
      const label = STATUS_META[status]?.label || status;
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, status } : item));
      toast.success(`Estado actualizado a ${label}.`);
      void loadData();
    } catch (error) {
      toast.error(error.response?.data?.error?.message || 'No se pudo actualizar el estado del evento.');
    } finally {
      setStatusSavingId('');
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteTarget) return;
    setDeletingEvent(true);
    try {
      await api.delete(`/api/superadmin/events/${deleteTarget.id}`);
      toast.success(`Evento “${deleteTarget.name}” eliminado.`);
      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      toast.error(error.response?.data?.error?.message || 'No se pudo eliminar el evento.');
    } finally {
      setDeletingEvent(false);
    }
  };

  return (
    <div className="relative flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar />
      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
        <div className="w-full">
          <PageHeader title="Eventos de la plataforma" subtitle="Consultá la actividad de los eventos y entrá a cada operación." actions={<Button variant="primary" leftIcon={<Plus size={18} aria-hidden="true" />} onClick={() => setIsCreateOpen(true)} data-tour="step-4">Crear evento</Button>} />

          <PageErrorBanner message={pageError} onRetry={loadData} />

          {metrics && (
            <section aria-label="Resumen de la plataforma" className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border-subtle bg-border-subtle lg:grid-cols-4">
              {[
                { label: 'Eventos activos', value: metrics.activeEvents.toLocaleString('es-AR') },
                { label: 'Próximos 30 días', value: metrics.upcoming30Days.toLocaleString('es-AR') },
                { label: 'Inscripciones registradas', value: metrics.totalRegistrations.toLocaleString('es-AR'), meta: search.trim() ? 'En los eventos coincidentes' : 'En toda la organización' },
                { label: 'Ingresos brutos registrados', value: formatDashboardRevenue(metrics), valueClassName: 'text-lg', meta: `Por moneda · pagos aprobados${search.trim() ? ' en coincidencias' : ''}` },
              ].map((metric) => (
                <div key={metric.label} className="bg-surface px-5 py-5 sm:px-6">
                  <p className="text-xs font-medium text-text-secondary">{metric.label}</p>
                  <p className={`financial-value mt-2.5 whitespace-pre-line font-bold leading-none text-text-primary ${metric.valueClassName || 'text-[1.75rem]'}`}>{metric.value}</p>
                  {metric.meta && <p className="mt-2 text-xs leading-4 text-text-muted">{metric.meta}</p>}
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="events-list-title">
            <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <h2 id="events-list-title" className="text-2xl font-bold tracking-[-0.025em] text-text-primary">Eventos{!loading && displayedEvents.length > 0 && <span className="table-number ml-2.5 text-lg font-semibold text-text-muted">{displayedEvents.length}</span>}</h2>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex max-w-full self-start overflow-x-auto rounded-xl border border-border bg-surface-sunken p-1 [scrollbar-width:thin]" role="group" aria-label="Filtrar eventos">
                  {FILTERS.map((filter) => (
                    <button key={filter.id} type="button" onClick={() => setEventFilter(filter.id)} aria-pressed={eventFilter === filter.id} className={`min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${eventFilter === filter.id ? 'bg-brand-primary/15 text-brand-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>
                      {filter.label}
                    </button>
                  ))}
                </div>
                <div className="w-full sm:w-72"><Input type="search" aria-label="Buscar eventos" placeholder="Buscar eventos..." value={search} onChange={(event) => setSearch(event.target.value)} leftIcon={<Search size={18} aria-hidden="true" />} /></div>
                <button type="button" onClick={() => setSortOrder((value) => value === 'recent' ? 'upcoming' : 'recent')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-border bg-surface px-3.5 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" aria-label="Cambiar orden de eventos">
                  <ArrowUpDown size={16} aria-hidden="true" />{sortOrder === 'recent' ? 'Más recientes' : 'Más próximos'}<ChevronDown size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            {loading ? <PageLoader text="Cargando eventos..." /> : displayedEvents.length === 0 ? (
              <EmptyState icon={Calendar} title="No hay eventos para mostrar" message={search ? 'Probá con otra búsqueda.' : 'Creá tu primer evento para empezar a gestionar inscripciones.'} action={<Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => setIsCreateOpen(true)}>Crear evento</Button>} />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[860px] border-collapse text-left">
                    <thead className="border-b border-border-subtle text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      <tr>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Evento</th>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Fecha</th>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Estado</th>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Inscripciones</th>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Último movimiento</th>
                        <th scope="col" className="px-6 py-3.5 font-semibold">Atención</th>
                        <th scope="col" className="px-6 py-3.5 text-right font-semibold"><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>{displayedEvents.map((event) => <EventRow key={event.id} event={event} user={user} onEdit={setEditingEvent} onManage={(eventId) => navigate(`/event/${eventId}`)} onApprove={handleApproveEvent} onDelete={setDeleteTarget} onStatusChange={handleStatusChange} statusSaving={statusSavingId === event.id} />)}</tbody>
                  </table>
                </div>
                <div className="md:hidden">{displayedEvents.map((event) => <EventMobileCard key={event.id} event={event} user={user} onEdit={setEditingEvent} onManage={(eventId) => navigate(`/event/${eventId}`)} onApprove={handleApproveEvent} onDelete={setDeleteTarget} onStatusChange={handleStatusChange} statusSaving={statusSavingId === event.id} />)}</div>
              </div>
            )}
          </section>

          {isCreateOpen && <CreateEventModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} onCreated={loadData} />}
          {editingEvent && <EditEventModal open={!!editingEvent} event={editingEvent} onClose={() => setEditingEvent(null)} onSaved={loadData} />}
          {deleteTarget && <ConfirmDialog title="Eliminar evento" message={`Vas a eliminar “${deleteTarget.name}”. El evento dejará de estar disponible para la operación.`} confirmLabel="Eliminar evento" loading={deletingEvent} onConfirm={handleDeleteEvent} onClose={() => setDeleteTarget(null)} />}
        </div>
      </main>
    </div>
  );
}
