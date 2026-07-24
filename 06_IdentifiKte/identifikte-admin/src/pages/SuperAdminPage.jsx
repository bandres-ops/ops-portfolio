import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Calendar, CalendarDays, Users, DollarSign, TrendingUp, Plus, Search } from 'lucide-react';
import CreateEventModal from '../components/superadmin/CreateEventModal';
import EditEventModal from '../components/superadmin/EditEventModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';

const STATUS_BADGE = {
  active: { label: 'Activo', variant: 'success' },
  draft: { label: 'Borrador', variant: 'warning' },
  finished: { label: 'Finalizado', variant: 'primary' },
  archived: { label: 'Archivado', variant: 'default' },
};

function StatCard({ icon: Icon, label, value, colorClass, bgClass }) {
  return (
    <Card elevated hover className={`group border border-border-subtle hover:border-[${colorClass.replace('text-', '')}]/30 hover:shadow-md transition-all duration-300 bg-surface-base`}>
      <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
        <div className="flex items-start justify-between mb-2">
          <div className="text-sm font-medium text-text-secondary tracking-wide uppercase pr-2">{label}</div>
          <div className={`p-2 rounded-lg flex items-center justify-center ${bgClass} ${colorClass}`}>
            <Icon size={20} strokeWidth={2} />
          </div>
        </div>
        <div>
          <div className="text-4xl font-bold text-text-primary tracking-tight mb-1.5">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SuperAdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');

  // Top card dynamic logic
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
  }, [loadData]);

  const formatMoney = (n, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', { style: 'currency', currency }).format(n || 0);
  };

  const refreshEvents = async () => {
    await loadData();
  };

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Dashboard</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Resumen global de todos los eventos</p>
          </div>
          <Button variant="primary" onClick={() => setIsCreateOpen(true)} className="shadow-brand-primary/20">
            <Plus size={18} />
            Crear Evento
          </Button>
        </div>

        <PageErrorBanner message={pageError} onRetry={refreshEvents} />

        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
            <StatCard 
              icon={CalendarDays} 
              label="Eventos activos" 
              value={stats.active_events} 
              colorClass="text-brand-primary" 
              bgClass="bg-brand-primary/10" 
            />
            <StatCard 
              icon={Users} 
              label="Total asistentes" 
              value={parseInt(stats.total_registrations).toLocaleString('es-AR')} 
              colorClass="text-purple-600" 
              bgClass="bg-purple-600/10" 
            />
            <StatCard 
              icon={DollarSign} 
              label="Ingresos este mes" 
              value={formatMoney(stats.monthly_revenue)} 
              colorClass="text-semantic-success" 
              bgClass="bg-semantic-success/10" 
            />
            <StatCard 
              icon={TrendingUp} 
              label="Tasa de pago" 
              value={`${parseFloat(stats.payment_rate || 0).toFixed(1)}%`} 
              colorClass="text-semantic-warning" 
              bgClass="bg-semantic-warning/10" 
            />
          </div>
        )}

        <Card className="bg-surface-elevated p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 p-1">
            <h2 className="text-lg font-bold text-text-primary">Mis Eventos</h2>
            <div className="w-full md:w-64">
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
            <div className="flex flex-col items-center justify-center py-8 text-text-tertiary">
              Cargando eventos...
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-text-tertiary">
              <EmptyState icon={Calendar} title="Sin eventos" message="Aún no se ha creado ningún evento." />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {events.map((evt) => {
                const badge = STATUS_BADGE[evt.status] || STATUS_BADGE.draft;
                const isPaidEvent = Number(evt.settings?.price || 0) > 0;
                const metricRate = evt.stats.totalRegistrations > 0
                  ? isPaidEvent
                    ? Math.round((evt.stats.totalPaid / evt.stats.totalRegistrations) * 100)
                    : Math.round((evt.stats.totalCheckIn / evt.stats.totalRegistrations) * 100)
                  : 0;
                const metricLabel = isPaidEvent ? 'Tasa de Pago' : 'Tasa de Asistencia';
                
                return (
                  <Card key={evt.id} hover className="flex flex-col shadow-sm p-2">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex-1">
                        <h3 className="text-lg font-extrabold text-text-primary leading-tight line-clamp-2 mb-1">{evt.name}</h3>
                        <div className="flex items-center gap-2 text-xs text-text-tertiary font-medium">
                          <CalendarDays size={12} />
                          <span>{new Date(evt.dates.startDate).toLocaleDateString('es-AR')}</span>
                        </div>
                      </div>
                      <Badge variant={badge.variant} className="shrink-0">{badge.label}</Badge>
                    </div>
                    
                    <div className="flex items-center gap-2 text-sm text-text-secondary mb-5 bg-surface-overlay/50 rounded-lg p-2 border border-border-subtle">
                      <div className="w-6 h-6 rounded-full bg-brand-primary/10 flex items-center justify-center shrink-0">
                        <Users size={12} className="text-brand-primary" />
                      </div>
                      <span className="font-medium truncate">{evt.admin.name}</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-y-4 gap-x-2 py-4 border-y border-border-subtle mb-5">
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">Inscriptos</span>
                        <span className="text-xl font-black text-text-primary">{evt.stats.totalRegistrations}</span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">Ingresos</span>
                        <span className="text-xl font-black text-semantic-success">{formatMoney(evt.stats.revenue)}</span>
                      </div>
                      
                      <div className="col-span-2 flex flex-col gap-1.5 mt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">{metricLabel}</span>
                          <span className="text-xs font-bold text-text-primary">{metricRate}%</span>
                        </div>
                        <div className="h-1.5 bg-surface-overlay rounded-full overflow-hidden">
                          <div className="h-full bg-brand-primary transition-all duration-slow ease-standard" style={{ width: `${metricRate}%` }} />
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex gap-2 mt-auto">
                      {user?.accessScope === 'superadmin' && evt.status === 'draft' && (
                        <Button
                          variant="primary"
                          className="flex-1"
                          onClick={() => handleApproveEvent(evt.id)}
                        >
                          Aprobar
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="compact"
                        className="flex-1 bg-surface-base"
                        onClick={() => setEditingEvent(evt)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="primary"
                        size="compact"
                        className="flex-1"
                        onClick={() => navigate(`/event/${evt.id}`)}
                      >
                        Gestionar
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </Card>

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

