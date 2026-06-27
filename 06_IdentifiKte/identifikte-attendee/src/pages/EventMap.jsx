import { ArrowLeft, Map as MapIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function EventMap() {
  const navigate = useNavigate();

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ padding: '24px', position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, display: 'flex', alignItems: 'center', gap: '16px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'rgba(0,0,0,0.5)', padding: '12px', borderRadius: '50%', backdropFilter: 'blur(10px)' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px', textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>Mapa del Recinto</h1>
      </header>

      <div style={{ flex: 1, background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', padding: '24px', textAlign: 'center' }}>
        <MapIcon size={64} style={{ opacity: 0.2, marginBottom: '24px' }} />
        <p style={{ color: 'var(--text-soft)' }}>El mapa interactivo se cargará aquí usando Leaflet u OpenStreetMap con los puntos de interés del evento marcados.</p>
      </div>

      <div className="glass-card" style={{ margin: '24px', position: 'absolute', bottom: 0, left: 0, right: 0 }}>
        <h3 style={{ fontSize: '16px', marginBottom: '12px' }}>Puntos de Interés</h3>
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto' }}>
          <span style={{ background: 'var(--surface)', padding: '6px 12px', borderRadius: '16px', fontSize: '14px', whiteSpace: 'nowrap' }}>Baños</span>
          <span style={{ background: 'var(--surface)', padding: '6px 12px', borderRadius: '16px', fontSize: '14px', whiteSpace: 'nowrap' }}>Barras</span>
          <span style={{ background: 'var(--surface)', padding: '6px 12px', borderRadius: '16px', fontSize: '14px', whiteSpace: 'nowrap' }}>Salidas</span>
          <span style={{ background: 'var(--surface)', padding: '6px 12px', borderRadius: '16px', fontSize: '14px', whiteSpace: 'nowrap' }}>Comida</span>
        </div>
      </div>
    </div>
  );
}
