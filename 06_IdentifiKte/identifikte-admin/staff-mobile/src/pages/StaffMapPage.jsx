import { useParams } from 'react-router-dom';
import { Map, Navigation } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { useTelemetry } from '../hooks/useTelemetry';

export default function StaffMapPage() {
  const { eventId } = useParams();
  const { gpsData, gpsStatus } = useTelemetry();

  return (
    <MobileShell eventId={eventId}>
      <section className="hero-panel" style={{ background: 'rgba(34, 197, 94, 0.1)', borderRadius: '32px' }}>
        <div className="hero-glow hero-glow-b" />
        <div className="hero-copy">
          <div className="hero-chip" style={{ color: '#86efac', background: 'rgba(34, 197, 94, 0.2)' }}>
            <Map size={14} /> Mapa Operativo
          </div>
          <h2 style={{ fontSize: '24px' }}>Tu Posición</h2>
          <p>La ubicación GPS está siendo compartida con el centro de control en tiempo real.</p>
        </div>
      </section>

      <section className="status-card" style={{ marginTop: '16px', borderRadius: '32px' }}>
        <div className="status-card-head">
          <h3 style={{ fontSize: '20px' }}>Datos de Telemetría</h3>
        </div>
        <div className="status-row">
          <span>Estado GPS</span>
          <strong className={gpsStatus === 'active' ? 'text-success' : 'text-danger'}>{gpsStatus.toUpperCase()}</strong>
        </div>
        <div className="status-row">
          <span>Latitud</span>
          <strong>{gpsData.lat ? gpsData.lat.toFixed(6) : 'N/A'}</strong>
        </div>
        <div className="status-row">
          <span>Longitud</span>
          <strong>{gpsData.lng ? gpsData.lng.toFixed(6) : 'N/A'}</strong>
        </div>
        <div className="status-row">
          <span>Precisión</span>
          <strong>{gpsData.accuracy ? `~${Math.round(gpsData.accuracy)}m` : 'N/A'}</strong>
        </div>
      </section>

      <div style={{ marginTop: '16px', padding: '16px', textAlign: 'center', color: 'var(--text-soft)', fontSize: '14px' }}>
        <Navigation size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
        <div>El mapa interactivo con Leaflet estará disponible pronto para teléfonos. Por ahora, se envía tu ubicación a la base central.</div>
      </div>
    </MobileShell>
  );
}
