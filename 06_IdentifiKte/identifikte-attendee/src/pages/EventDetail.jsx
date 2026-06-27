import { MapPin, Calendar, ArrowLeft, QrCode } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Link, useNavigate } from 'react-router-dom';

export default function EventDetail() {
  const navigate = useNavigate();

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', paddingBottom: '90px' }}>
      <div style={{ height: '300px', background: 'linear-gradient(to bottom, rgba(0,0,0,0.2), #000), url("https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800") center/cover', position: 'relative' }}>
        <button onClick={() => navigate(-1)} style={{ position: 'absolute', top: '24px', left: '24px', background: 'rgba(0,0,0,0.5)', padding: '12px', borderRadius: '50%', backdropFilter: 'blur(10px)' }}>
          <ArrowLeft size={24} />
        </button>
      </div>

      <div style={{ padding: '24px', marginTop: '-40px', position: 'relative', zIndex: 10 }}>
        <span style={{ background: 'var(--primary)', padding: '4px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: 700 }}>VIP</span>
        <h1 style={{ fontSize: '32px', margin: '12px 0' }}>Festival de la Primavera</h1>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-soft)' }}>
            <Calendar size={20} color="var(--primary)" />
            <span>Sáb, 15 Nov 2026 • 15:00 hs</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-soft)' }}>
            <MapPin size={20} color="var(--primary)" />
            <span>Predio Ferial, Buenos Aires</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <Link to="/events/1/schedule" className="glass-card" style={{ padding: '16px', textAlign: 'center' }}>
            <Calendar size={24} style={{ margin: '0 auto 8px' }} color="var(--secondary)" />
            <span style={{ fontWeight: 600 }}>Cronograma</span>
          </Link>
          <Link to="/events/1/map" className="glass-card" style={{ padding: '16px', textAlign: 'center' }}>
            <MapPin size={24} style={{ margin: '0 auto 8px' }} color="var(--secondary)" />
            <span style={{ fontWeight: 600 }}>Mapa</span>
          </Link>
        </div>

        <div style={{ marginTop: '32px' }}>
          <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Tu Entrada</h3>
          <Link to="/wallet" style={{ display: 'block', background: 'linear-gradient(to right, var(--primary), var(--secondary))', padding: '20px', borderRadius: '24px', textDecoration: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ fontWeight: 600, fontSize: '18px' }}>Ver Código QR</p>
              <span style={{ fontSize: '14px', opacity: 0.8 }}>Listo para escanear</span>
            </div>
            <QrCode size={32} />
          </Link>
        </div>
      </div>
    </div>
  );
}
