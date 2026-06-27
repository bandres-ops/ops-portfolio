import { useMemo } from 'react';
import { MapPinned, Play, Pause, RefreshCw, Satellite } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { MobileShell } from '../components/MobileShell';
import { useLocationReporter } from '../context/LocationContext';

const formatAccuracy = (value) => {
  if (value == null) return 'Sin precision';
  return `${Math.round(Number(value))} m`;
};

const formatTime = (value) => {
  if (!value) return 'Sin envio';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin envio';
  return date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
};

export default function LocationPage() {
  const { eventId } = useParams();
  const location = useLocationReporter();

  const coordsLabel = useMemo(() => {
    if (!location?.lastLocation) return 'Aun sin coordenadas';
    const { latitude, longitude } = location.lastLocation;
    return `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
  }, [location?.lastLocation]);

  return (
    <MobileShell eventId={eventId}>
      <section className="location-card-mobile">
        <div className="section-head">
          <div>
            <span className="section-kicker">GPS</span>
            <h2>Ubicacion en vivo</h2>
          </div>
          <MapPinned size={18} />
        </div>

        <div className={`location-state ${location?.connected ? 'ok' : 'bad'}`}>
          <Satellite size={16} />
          {location?.connected ? 'Conectado al socket' : 'Sin conexion al socket'}
        </div>

        {location?.sharing && (
          <div className="inline-banner warning" style={{ marginTop: '1rem', backgroundColor: '#fffbeb', color: '#b45309', padding: '12px', borderRadius: '8px', border: '1px solid #fef3c7' }}>
            <strong>⚠️ Atención:</strong> Mantén la pantalla encendida y esta app visible. El modo reposo de tu celular puede pausar la sincronización GPS.
          </div>
        )}

        <div className="location-grid">
          <article>
            <span>Estado</span>
            <strong>{location?.status || 'idle'}</strong>
          </article>
          <article>
            <span>Ultimo envio</span>
            <strong>{formatTime(location?.lastSentAt)}</strong>
          </article>
          <article>
            <span>Precision</span>
            <strong>{formatAccuracy(location?.lastLocation?.accuracy)}</strong>
          </article>
          <article>
            <span>Coordenadas</span>
            <strong>{coordsLabel}</strong>
          </article>
        </div>

        {location?.error && <div className="inline-banner error">{location.error}</div>}

        <div className="location-actions">
          {!location?.connected && (
             <button
              className="primary-btn"
              onClick={location?.reconnect}
              type="button"
              style={{ backgroundColor: '#ef4444', marginBottom: '8px' }}
            >
              <RefreshCw size={16} />
              Reconectar Socket
            </button>
          )}
          <button
            className="primary-btn"
            onClick={location?.sendLocation}
            type="button"
            disabled={!location?.connected}
          >
            <RefreshCw size={16} />
            Enviar ahora
          </button>
          <button
            className="ghost-btn"
            onClick={location?.sharing ? location?.disableSharing : location?.enableSharing}
            type="button"
          >
            {location?.sharing ? <Pause size={16} /> : <Play size={16} />}
            {location?.sharing ? 'Pausar GPS' : 'Reanudar GPS'}
          </button>
        </div>
      </section>
    </MobileShell>
  );
}
