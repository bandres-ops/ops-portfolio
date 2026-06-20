import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { MobileShell } from '../components/MobileShell';
import { useLocationReporter } from '../context/LocationContext';

const formatUpdatedAt = (value) => {
  if (!value) return 'Sin actualizaciones';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin actualizaciones';
  return date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
};

export default function DashboardPage() {
  const { eventId } = useParams();
  const location = useLocationReporter();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchStats = async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    setError('');

    try {
      const { data } = await api.get(`/api/events/${eventId}/stats`);
      setStats(data?.data || null);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos cargar el dashboard.');
    } finally {
      if (showSpinner) setLoading(false);
      else setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats(true);
  }, [eventId]);

  return (
    <MobileShell eventId={eventId} eventName={stats?.event_name}>
      <section className="hero-panel">
        <div className="hero-glow hero-glow-a" />
        <div className="hero-glow hero-glow-b" />

        <div className="hero-copy">
          <div className="hero-chip">
            <Activity size={14} />
            Dashboard Staff
          </div>
          <h2>{stats?.event_name || 'Cargando evento...'}</h2>
          <p>Vista operativa para revisar el estado del evento y seguir el ritmo de acceso en tiempo real.</p>
        </div>

        <button className="icon-button" type="button" onClick={() => fetchStats(false)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
          {refreshing ? 'Actualizando' : 'Actualizar'}
        </button>
      </section>

      {error && <div className="inline-banner error">{error}</div>}

      <section className="stats-grid-mobile">
        <article className="metric-card">
          <span className="metric-label">Estado online</span>
          <strong className={`metric-value ${location?.connected ? 'ok' : 'bad'}`}>
            {location?.connected ? (
              <>
                <Wifi size={16} />
                Online
              </>
            ) : (
              <>
                <WifiOff size={16} />
                Offline
              </>
            )}
          </strong>
        </article>

        <article className="metric-card">
          <span className="metric-label">Check-ins</span>
          <strong className="metric-value">{loading ? '...' : stats?.checked_in || 0}</strong>
        </article>

        <article className="metric-card">
          <span className="metric-label">Total</span>
          <strong className="metric-value">{loading ? '...' : stats?.total || 0}</strong>
        </article>

        <article className="metric-card">
          <span className="metric-label">Ultima actualizacion</span>
          <strong className="metric-value">{formatUpdatedAt(location?.lastSentAt)}</strong>
        </article>
      </section>

      <section className="status-card">
        <div className="status-card-head">
          <CheckCircle2 size={18} />
          <div>
            <h3>{stats?.event_name || 'Evento'}</h3>
            <p>{location?.sharing ? 'Ubicacion activa' : 'Ubicacion pausada'}</p>
          </div>
        </div>

        <div className="status-row">
          <span>Conectado al socket</span>
          <strong>{location?.connected ? 'Si' : 'No'}</strong>
        </div>
        <div className="status-row">
          <span>Estado GPS</span>
          <strong>{location?.status || 'idle'}</strong>
        </div>
        <div className="status-row">
          <span>Error</span>
          <strong>{location?.error || 'Sin errores'}</strong>
        </div>
      </section>

      {loading && <div className="inline-banner">Cargando dashboard...</div>}
    </MobileShell>
  );
}
