import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Plus,
  Search,
  TrendingUp,
  Trash2,
  Users,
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

const STATUS_META = {
  active: { label: 'Activo', className: 'border-brand-primary/25 bg-brand-primary/10 text-brand-primary', dot: 'bg-brand-primary' },
  draft: { label: 'Borrador', className: 'border-warning/25 bg-warning/10 text-warning', dot: 'bg-warning' },
  finished: { label: 'Finalizado', className: 'border-info/25 bg-info/10 text-info', dot: 'bg-info' },
  archived: { label: 'Archivado', className: 'border-border bg-surface-hover text-text-secondary', dot: 'bg-text-muted' },
};

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'active', label: 'Activos' },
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

function EventMark({ event }) {
  const logoUrl = event.settings?.logo_url || event.settings?.logoUrl;
  const [imageFailed, setImageFailed] = useState(false);

  if (logoUrl && !imageFailed) {
    return (
      <img
        src={logoUrl}
        alt={`Logo de ${event.name}`}
        className="h-14 w-14 shrink-0 rounded-xl border border-white/10 bg-surface-hover object-cover"
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-brand-primary/15 bg-brand-primary/10 text-brand-primary">
      <CalendarDays size={26} strokeWidth={1.7} aria-hidden="true" />
    </div>
  );
}

function EventRow({ event, user, onEdit, onManage, onApprove, onDelete, onStatusChange, statusSaving }) {
  const canApprove = user?.accessScope === 'superadmin' && event.status === 'draft';

  return (
    <tr className="border-b border-border-subtle last:border-b-0 transition-colors hover:bg-white/[0.018]">
      <td className="px-5 py-4 md:px-6">
        <div className="flex min-w-[240px] items-center gap-4">
          <EventMark event={event} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-text-primary md:text-[15px]">{event.name}</p>
            <p className="mt-1 truncate text-xs text-text-secondary">{event.organization?.name || event.admin?.name || 'Organización'}</p>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-sm text-text-secondary md:px-6">{formatEventDate(event.dates?.startDate)}</td>
      <td className="whitespace-nowrap px-5 py-4 md:px-6"><EventStatus status={event.status} disabled={statusSaving} onChange={(status) => onStatusChange(event, status)} /></td>
      <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-text-primary md:px-6">{event.stats?.totalRegistrations || 0}</td>
      <td className="px-5 py-4 text-right md:px-6">
        <div className="flex justify-end gap-2">
          {canApprove && <Button variant="outline" size="compact" onClick={() => onApprove(event.id)}>Aprobar</Button>}
          <Button variant="ghost" size="compact" onClick={() => onEdit(event)}>Editar</Button>
          <Button variant="ghost" size="compact" className="text-danger hover:bg-semantic-error/10 hover:text-danger" onClick={() => onDelete(event)} aria-label={`Eliminar ${event.name}`}><Trash2 size={16} /></Button>
          <Button variant="primary" size="compact" rightIcon={<ChevronRight size={15} aria-hidden="true" />} onClick={() => onManage(event.id)}>
            Gestionar
          </Button>
        </div>
      </td>
    </tr>
  );
}

function EventMobileCard({ event, user, onEdit, onManage, onApprove, onDelete, onStatusChange, statusSaving }) {
  const canApprove = user?.accessScope === 'superadmin' && event.status === 'draft';
  return (
    <article className="border-b border-border-subtle p-4 last:border-b-0">
      <div className="flex items-start gap-3">
        <EventMark event={event} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold text-text-primary">{event.name}</p>
          <p className="mt-1 truncate text-xs text-text-secondary">{event.organization?.name || event.admin?.name || 'Organización'}</p>
          <div className="mt-3"><EventStatus status={event.status} disabled={statusSaving} onChange={(status) => onStatusChange(event, status)} /></div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-border-subtle py-3 text-xs">
        <div><dt className="text-text-muted">Fecha</dt><dd className="mt-1 font-medium text-text-primary">{formatEventDate(event.dates?.startDate)}</dd></div>
        <div><dt className="text-text-muted">Inscriptos</dt><dd className="mt-1 font-medium text-text-primary">{event.stats?.totalRegistrations || 0}</dd></div>
      </dl>
      <div className="mt-4 flex gap-2">
        {canApprove && <Button variant="outline" size="compact" className="flex-1" onClick={() => onApprove(event.id)}>Aprobar</Button>}
        <Button variant="outline" size="compact" className="flex-1" onClick={() => onEdit(event)}>Editar</Button>
        <Button variant="outline" size="compact" className="text-danger" onClick={() => onDelete(event)} aria-label={`Eliminar ${event.name}`}><Trash2 size={16} /></Button>
        <Button variant="primary" size="compact" className="flex-1" onClick={() => onManage(event.id)}>Gestionar</Button>
      </div>
    </article>
  );
}

export default function SuperAdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState(null);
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

  const isAnyPaidEvent = events.some((event) => Number(event.settings?.price || 0) > 0);
  const totalRegsForTop = events.reduce((sum, event) => sum + (event.stats?.totalRegistrations || 0), 0);
  const topMetricLabel = isAnyPaidEvent ? 'Tasa de pago' : 'Tasa de asistencia';
  const topMetricValue = totalRegsForTop > 0
    ? isAnyPaidEvent
      ? (events.reduce((sum, event) => sum + (event.stats?.totalPaid || 0), 0) / totalRegsForTop) * 100
      : (events.reduce((sum, event) => sum + (event.stats?.totalCheckIn || 0), 0) / totalRegsForTop) * 100
    : parseFloat(stats?.payment_rate || 0);

  const displayedEvents = useMemo(() => {
    const filtered = events.filter((event) => {
      if (eventFilter === 'active') return event.status === 'active';
      if (eventFilter === 'finished') return ['finished', 'archived'].includes(event.status);
      return true;
    });

    return [...filtered].sort((first, second) => {
      const firstDate = dateValue(first.dates?.startDate || first.createdAt);
      const secondDate = dateValue(second.dates?.startDate || second.createdAt);
      return sortOrder === 'recent' ? secondDate - firstDate : firstDate - secondDate;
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
      const [eventsRes, statsRes] = await Promise.all([
        api.get('/api/superadmin/events', { params: { search: search.trim() || undefined, limit: 20 } }),
        api.get('/api/superadmin/stats'),
      ]);
      setEvents(eventsRes.data.data.events);
      setStats(statsRes.data.data);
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

  const formatMoney = (amount, currency = 'ARS') => {
    if (amount == null) return '—';
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount || 0);
  };
  const formatRevenueByCurrency = (amount, buckets = []) => buckets.length > 1
    ? buckets.map((bucket) => `${formatMoney(bucket.amount, bucket.currency)} ${bucket.currency}`).join(' · ')
    : formatMoney(amount, buckets[0]?.currency || 'ARS');

  return (
    <div className="relative flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar />
      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
        <div className="w-full">
          <header className="mb-8 flex flex-col gap-5 border-b border-border-subtle pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-[-0.035em] text-text-primary sm:text-4xl">Mis eventos</h1>
              <p className="mt-1.5 text-base text-text-secondary sm:text-lg">Gestioná tus eventos y entrá a cada operación.</p>
            </div>
            <div className="flex items-center self-end sm:self-auto">
              <Button variant="primary" leftIcon={<Plus size={18} aria-hidden="true" />} onClick={() => setIsCreateOpen(true)} data-tour="step-4">
                Crear evento
              </Button>
            </div>
          </header>

          <PageErrorBanner message={pageError} onRetry={loadData} />

          {stats && (
            <section className="mb-10 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de eventos">
              {[
                { label: 'Eventos activos', value: stats.active_events, icon: CalendarDays, tone: 'text-brand-primary bg-brand-primary/10' },
                { label: 'Total asistentes', value: totalRegsForTop.toLocaleString('es-AR'), icon: Users, tone: 'text-info bg-info/10' },
                { label: 'Ingresos por moneda', value: formatRevenueByCurrency(stats.monthly_revenue, stats.revenue_by_currency || []), icon: DollarSign, tone: 'text-brand-primary bg-brand-primary/10' },
                { label: topMetricLabel, value: `${topMetricValue.toFixed(1)}%`, icon: TrendingUp, tone: 'text-warning bg-warning/10' },
              ].map(({ label, value, icon: Icon, tone }) => (
                <div key={label} className="flex min-h-32 items-center gap-5 rounded-xl border border-border bg-surface px-5 py-5">
                  <div className={`grid h-16 w-16 place-items-center rounded-xl ${tone}`}><Icon size={29} strokeWidth={1.8} aria-hidden="true" /></div>
                  <div className="min-w-0"><p className="text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p><p className="mt-1 text-sm text-text-secondary">{label}</p></div>
                </div>
              ))}
            </section>
          )}

          <section aria-labelledby="events-list-title">
            <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <h2 id="events-list-title" className="text-2xl font-bold tracking-[-0.025em] text-text-primary">Eventos</h2>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="inline-flex self-start rounded-xl border border-border bg-surface-sunken p-1" role="group" aria-label="Filtrar eventos">
                  {FILTERS.map((filter) => (
                    <button key={filter.id} type="button" onClick={() => setEventFilter(filter.id)} aria-pressed={eventFilter === filter.id} className={`min-h-10 rounded-lg px-3 text-sm font-medium transition-colors ${eventFilter === filter.id ? 'bg-brand-primary/15 text-brand-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>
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
              <div className="overflow-hidden rounded-xl border border-border bg-surface">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[800px] border-collapse text-left">
                    <thead className="border-b border-border-subtle bg-white/[0.018] text-xs font-semibold text-text-secondary">
                      <tr>
                        <th scope="col" className="px-6 py-4">Evento</th>
                        <th scope="col" className="px-6 py-4">Fecha</th>
                        <th scope="col" className="px-6 py-4">Estado</th>
                        <th scope="col" className="px-6 py-4">Inscripciones</th>
                        <th scope="col" className="px-6 py-4 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody>{displayedEvents.map((event) => <EventRow key={event.id} event={event} user={user} onEdit={setEditingEvent} onManage={(eventId) => navigate(`/event/${eventId}`)} onApprove={handleApproveEvent} onDelete={setDeleteTarget} onStatusChange={handleStatusChange} statusSaving={statusSavingId === event.id} />)}</tbody>
                  </table>
                </div>
                <div className="md:hidden">{displayedEvents.map((event) => <EventMobileCard key={event.id} event={event} user={user} onEdit={setEditingEvent} onManage={(eventId) => navigate(`/event/${eventId}`)} onApprove={handleApproveEvent} onDelete={setDeleteTarget} onStatusChange={handleStatusChange} statusSaving={statusSavingId === event.id} />)}</div>
              </div>
            )}
          </section>

          {!loading && events.length > 0 && (
            <button type="button" onClick={() => setIsCreateOpen(true)} className="mt-6 flex w-full items-center justify-between rounded-xl border border-dashed border-border px-5 py-5 text-left transition-colors hover:border-border-strong hover:bg-surface">
              <span className="flex items-center gap-4"><span className="grid h-10 w-10 place-items-center rounded-full border border-border text-text-primary"><Plus size={20} aria-hidden="true" /></span><span><span className="block text-base font-semibold text-text-primary">¿Vas a crear otro evento?</span><span className="mt-0.5 block text-sm text-text-secondary">Empezá una nueva operación desde acá.</span></span></span>
              <span className="hidden text-sm font-semibold text-text-primary sm:block">Crear evento</span>
            </button>
          )}

          {isCreateOpen && <CreateEventModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} onCreated={loadData} />}
          {editingEvent && <EditEventModal open={!!editingEvent} event={editingEvent} onClose={() => setEditingEvent(null)} onSaved={loadData} />}
          {deleteTarget && <ConfirmDialog title="Eliminar evento" message={`Vas a eliminar “${deleteTarget.name}”. El evento dejará de estar disponible para la operación.`} confirmLabel="Eliminar evento" loading={deletingEvent} onConfirm={handleDeleteEvent} onClose={() => setDeleteTarget(null)} />}
        </div>
      </main>
    </div>
  );
}
