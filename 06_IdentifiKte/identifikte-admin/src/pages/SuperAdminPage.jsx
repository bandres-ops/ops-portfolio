import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { CalendarDays, Users, DollarSign, TrendingUp, Plus, Search } from 'lucide-react';
import CreateEventModal from '../components/superadmin/CreateEventModal';
import EditEventModal from '../components/superadmin/EditEventModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';

const STATUS_BADGE = {
  active: { label: 'Activo', variant: 'success' },
  draft: { label: 'Borrador', variant: 'warning' },
  finished: { label: 'Finalizado', variant: 'primary' },
  archived: { label: 'Archivado', variant: 'default' },
};

function StatCard({ icon: Icon, label, value, colorClass, bgClass }) {
  return (
    <Card className="flex items-center gap-4 hover:-translate-y-0.5 transition-transform duration-normal">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${bgClass} ${colorClass}`}>
        <Icon size={24} />
      </div>
      <div>
        <div className="text-2xl font-black text-text-primary tracking-tight">{value}</div>
        <div className="text-sm text-text-secondary mt-0.5">{label}</div>
      </div>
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

  const formatMoney = (n) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' }).format(n || 0);

  const refreshEvents = async () => {
    await loadData();
  };

  return (
    <div className="flex min-h-screen bg-surface-overlay page-transition-enter">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Dashboard</h1>
            <p className="text-text-secondary mt-1">Resumen global de todos los eventos</p>
          </div>
          <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
            <Plus size={16} />
            Crear Evento
          </Button>
        </div>

        <PageErrorBanner message={pageError} onRetry={refreshEvents} />

        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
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

        <Card className="bg-surface-elevated">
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
            <div className="flex flex-col items-center justify-center h-48 text-text-tertiary">
              Cargando eventos...
            </div>
          ) : events.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-text-tertiary">
              No hay eventos todavia.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {events.map((evt) => {
                const badge = STATUS_BADGE[evt.status] || STATUS_BADGE.draft;
                const payRate = evt.stats.totalRegistrations > 0
                  ? Math.round((evt.stats.totalPaid / evt.stats.totalRegistrations) * 100)
                  : 0;
                
                return (
                  <Card key={evt.id} className="flex flex-col hover:border-border-default transition-colors duration-normal shadow-sm">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="text-base font-bold text-text-primary leading-snug line-clamp-2">{evt.name}</h3>
                      <Badge variant={badge.variant} className="shrink-0">{badge.label}</Badge>
                    </div>
                    
                    <div className="flex flex-col gap-1 text-sm text-text-secondary mb-4">
                      <span>{new Date(evt.dates.startDate).toLocaleDateString('es-AR')}</span>
                      <span>{evt.admin.name}</span>
                    </div>
                    
                    <div className="flex items-center gap-4 py-4 border-y border-border-subtle mb-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <span className="text-base font-bold text-text-primary">{evt.stats.totalRegistrations}</span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">Inscriptos</span>
                      </div>
                      <div className="flex flex-col gap-1 flex-1">
                        <span className="text-base font-bold text-semantic-success">{payRate}%</span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">Pagado</span>
                      </div>
                      <div className="flex flex-col gap-1 flex-1">
                        <span className="text-base font-bold text-text-primary">{formatMoney(evt.stats.revenue)}</span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">Ingresos</span>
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
                        className="flex-1"
                        onClick={() => setEditingEvent(evt)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="secondary"
                        className="flex-1"
                        onClick={() => navigate(`/event/${evt.id}`)}
                      >
                        Gestionar &rarr;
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
