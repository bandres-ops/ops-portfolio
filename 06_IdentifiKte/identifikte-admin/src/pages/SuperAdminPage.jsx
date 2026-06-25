import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { CalendarDays, Users, DollarSign, TrendingUp, Plus, Search } from 'lucide-react';
import CreateEventModal from '../components/superadmin/CreateEventModal';
import EditEventModal from '../components/superadmin/EditEventModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import PageErrorBanner from '../components/PageErrorBanner';
import './SuperAdminPage.css';

const STATUS_BADGE = {
  active: { label: 'Activo', class: 'badge-success' },
  draft: { label: 'Borrador', class: 'badge-warning' },
  finished: { label: 'Finalizado', class: 'badge-info' },
  archived: { label: 'Archivado', class: 'badge-default' },
};

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ background: `${color}20`, color }}>
        <Icon size={22} />
      </div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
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
    <div className="layout">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle">Resumen global de todos los eventos</p>
          </div>
          <button className="btn-primary" id="btn-create-event" onClick={() => setIsCreateOpen(true)}>
            <Plus size={16} />
            Crear Evento
          </button>
        </div>

        <PageErrorBanner message={pageError} onRetry={refreshEvents} />

        {stats && (
          <div className="stats-grid">
            <StatCard icon={CalendarDays} label="Eventos activos" value={stats.active_events} color="#2563EB" />
            <StatCard icon={Users} label="Total asistentes" value={parseInt(stats.total_registrations).toLocaleString('es-AR')} color="#7C3AED" />
            <StatCard icon={DollarSign} label="Ingresos este mes" value={formatMoney(stats.monthly_revenue)} color="#10B981" />
            <StatCard icon={TrendingUp} label="Tasa de pago" value={`${parseFloat(stats.payment_rate || 0).toFixed(1)}%`} color="#F59E0B" />
          </div>
        )}

        <div className="section">
          <div className="section-header">
            <h2 className="section-title">Mis Eventos</h2>
            <div className="search-box">
              <Search size={16} className="search-icon" />
              <input
                id="search-events"
                type="text"
                placeholder="Buscar eventos..."
                className="input-field search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="loading-state">Cargando eventos...</div>
          ) : events.length === 0 ? (
            <div className="empty-state">No hay eventos todavia.</div>
          ) : (
            <div className="events-grid">
              {events.map((evt) => {
                const badge = STATUS_BADGE[evt.status] || STATUS_BADGE.draft;
                const payRate = evt.stats.totalRegistrations > 0
                  ? Math.round((evt.stats.totalPaid / evt.stats.totalRegistrations) * 100)
                  : 0;
                return (
                  <div key={evt.id} className="event-card card">
                    <div className="event-card-header">
                      <h3 className="event-name">{evt.name}</h3>
                      <span className={`badge ${badge.class}`}>{badge.label}</span>
                    </div>
                    <div className="event-meta">
                      <span>{new Date(evt.dates.startDate).toLocaleDateString('es-AR')}</span>
                      <span>{evt.admin.name}</span>
                    </div>
                    <div className="event-stats-row">
                      <div className="event-stat">
                        <span className="event-stat-val">{evt.stats.totalRegistrations}</span>
                        <span className="event-stat-lbl">Inscriptos</span>
                      </div>
                      <div className="event-stat">
                        <span className="event-stat-val" style={{ color: '#10B981' }}>{payRate}%</span>
                        <span className="event-stat-lbl">Pagado</span>
                      </div>
                      <div className="event-stat">
                        <span className="event-stat-val">{formatMoney(evt.stats.revenue)}</span>
                        <span className="event-stat-lbl">Ingresos</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                      {user?.accessScope === 'superadmin' && evt.status === 'draft' && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ flex: 1 }}
                          onClick={() => handleApproveEvent(evt.id)}
                        >
                          Aprobar
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ flex: 1, marginTop: 0 }}
                        onClick={() => setEditingEvent(evt)}
                      >
                        Editar
                      </button>
                      <button
                        id={`btn-manage-event-${evt.id}`}
                        className="btn-secondary event-manage-btn"
                        style={{ flex: 1, marginTop: 0 }}
                        onClick={() => navigate(`/event/${evt.id}`)}
                      >
                        Gestionar →
                      </button>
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
