import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Calendar, CalendarDays, Users, DollarSign, TrendingUp, Plus, Search } from 'lucide-react';
import CreateEventModal from '../components/superadmin/CreateEventModal';
import EditEventModal from '../components/superadmin/EditEventModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/PageLoader';
import { StatStrip } from '../components/ui/StatStrip';
import { PageHeader } from '../components/ui/PageHeader';

const STATUS_BADGE = {
  active: { label: 'Activo', variant: 'success' },
  draft: { label: 'Borrador', variant: 'warning' },
  finished: { label: 'Finalizado', variant: 'info' },
  archived: { label: 'Archivado', variant: 'default' },
};

export default function SuperAdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');

  const isAnyPaidEvent = events.some(e => Number(e.settings?.price || 0) > 0);
  const topMetricLabel = isAnyPaidEvent ? 'Tasa de pago' : 'Tasa de asistencia';
  const totalRegsForTop = events.reduce((sum, e) => sum + e.stats.totalRegistrations, 0);
  const topMetricValue = totalRegsForTop > 0
    ? isAnyPaidEvent
      ? (events.reduce((sum, e) => sum + e.stats.totalPaid, 0) / totalRegsForTop) * 100
      : (events.reduce((sum, e) => sum + e.stats.totalCheckIn, 0) / totalRegsForTop) * 100
    : parseFloat(stats?.payment_rate || 0);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);

  useEffect(() => {
    if (searchParams.get('action') === 'create-event') {
      setIsCreateOpen(true);
      // Clean up the URL so it doesn't stay open if they refresh later
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadData = useCallback(async () => {
    setPageError('');
    setLoading(true);
    try {
      const [eventsRes, statsRes] = await Promise.all([
        api.get('/api/superadmin/events', {
          params: {
            search: search.trim() || undefined,
            limit: 20,
          },
        }),
        api.get('/api/superadmin/stats'),
      ]);
      setEvents(eventsRes.data.data.events);
      setStats(statsRes.data.data);
    } catch (err) {
      const message = err.response?.data?.error?.message || 'No se pudieron cargar los eventos.';
      setPageError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  const handleApproveEvent = async (eventId) => {
    try {
      await api.patch(`/api/superadmin/events/${eventId}`, { status: 'active' });
      toast.success('Evento aprobado y activado correctamente.');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al aprobar el evento.');
    }
  };

  useEffect(() => {
    void loadData();
    
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'create-event') {
      setIsCreateOpen(true);
      // Clean up URL without reloading
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }
  }, [loadData]);

  const formatMoney = (n, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', { style: 'currency', currency }).format(n || 0);
  };

  const refreshEvents = async () => {
    await loadData();
  };

  return (
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">

        {/* ── Header ── */}
        <PageHeader
          title="Dashboard"
          subtitle="Resumen global de todos los eventos"
          actions={
            <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => setIsCreateOpen(true)} data-tour="step-4">
              Crear evento
            </Button>
          }
        />

        <PageErrorBanner message={pageError} onRetry={refreshEvents} />

        {/* ── Stat Strip (replaces 4 individual cards) ── */}
        {stats && (
          <StatStrip
            className="mb-8"
            items={[
              { label: 'Eventos activos', value: stats.active_events, icon: CalendarDays, color: 'success' },
              { label: 'Total asistentes', value: parseInt(stats.total_registrations).toLocaleString('es-AR'), icon: Users, color: 'metric' },
              { label: 'Ingresos este mes', value: formatMoney(stats.monthly_revenue), icon: DollarSign, color: 'success' },
              { label: topMetricLabel, value: `${topMetricValue.toFixed(1)}%`, icon: TrendingUp, color: 'warning' },
            ]}
          />
        )}

        {/* ── Events Section (open surface, no wrapper card) ── */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
            <h2 className="text-lg font-semibold text-text-primary">Mis eventos</h2>
            <div className="w-full md:w-72">
              <Input
                type="text"
                placeholder="Buscar eventos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search size={16} />}
              />
            </div>
          </div>

          {loading ? (
            <PageLoader text="Cargando eventos..." />
          ) : events.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="Sin eventos"
              message="Aún no se ha creado ningún evento. Creá uno con el botón de arriba."
              action={
                <Button variant="primary" leftIcon={<Plus size={16} />} onClick={() => setIsCreateOpen(true)} data-tour="step-4">
                  Crear evento
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
              {events.map((evt) => {
                const badge = STATUS_BADGE[evt.status] || STATUS_BADGE.draft;
                const isPaidEvent = Number(evt.settings?.price || 0) > 0;
                const metricRate = evt.stats.totalRegistrations > 0
                  ? isPaidEvent
                    ? Math.round((evt.stats.totalPaid / evt.stats.totalRegistrations) * 100)
                    : Math.round((evt.stats.totalCheckIn / evt.stats.totalRegistrations) * 100)
                  : 0;
                const metricLabel = isPaidEvent ? 'Pago' : 'Asistencia';

                return (
                  <div
                    key={evt.id}
                    className="group bg-surface-overlay border border-border-default rounded-xl p-5 hover:border-border-strong hover:bg-surface-hover transition-colors duration-150 flex flex-col"
                  >
                    {/* Top: name + badge */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[15px] font-semibold text-text-primary leading-snug line-clamp-2">{evt.name}</h3>
                        <div className="flex items-center gap-1.5 mt-1 text-xs text-text-tertiary">
                          <CalendarDays size={12} />
                          <span>{new Date(evt.dates.startDate).toLocaleDateString('es-AR')}</span>
                        </div>
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>

                    {/* Org info */}
                    <div className="flex items-center gap-2 text-xs text-text-secondary mb-4">
                      <div className="w-5 h-5 rounded bg-surface-input flex items-center justify-center shrink-0">
                        <Users size={10} className="text-text-tertiary" />
                      </div>
                      <span className="truncate">{evt.admin.name}</span>
                    </div>

                    {/* Metrics row */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-4 py-3 border-t border-border-subtle mb-4">
                      <div className="order-1">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-text-tertiary mb-0.5">Inscriptos</div>
                        <div className="text-lg font-bold text-text-primary">{evt.stats.totalRegistrations}</div>
                      </div>
                      <div className="order-3 md:order-2 col-span-2 md:col-span-1">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-text-tertiary mb-0.5">Ingresos</div>
                        <div className="text-lg font-bold text-semantic-success">{formatMoney(evt.stats.revenue)}</div>
                      </div>
                      <div className="order-2 md:order-3">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-text-tertiary mb-0.5">{metricLabel}</div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-text-primary">{metricRate}%</span>
                        </div>
                        <div className="h-1 bg-surface-input rounded-full overflow-hidden mt-1">
                          <div className="h-full bg-brand-green rounded-full transition-all duration-500" style={{ width: `${metricRate}%` }} />
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 mt-auto">
                      {user?.accessScope === 'superadmin' && evt.status === 'draft' && (
                        <Button variant="primary" size="compact" className="flex-1" onClick={() => handleApproveEvent(evt.id)}>
                          Aprobar
                        </Button>
                      )}
                      <Button variant="ghost" size="compact" className="flex-1" onClick={() => setEditingEvent(evt)}>
                        Editar
                      </Button>
                      <Button variant="primary" size="compact" className="flex-1" onClick={() => navigate(`/event/${evt.id}`)}>
                        Gestionar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {isCreateOpen && (
          <CreateEventModal
            open={isCreateOpen}
            onClose={() => setIsCreateOpen(false)}
            onCreated={refreshEvents}
          />
        )}

        {editingEvent && (
          <EditEventModal
            open={!!editingEvent}
            event={editingEvent}
            onClose={() => setEditingEvent(null)}
            onSaved={refreshEvents}
          />
        )}
      </main>
    </div>
  );
}
