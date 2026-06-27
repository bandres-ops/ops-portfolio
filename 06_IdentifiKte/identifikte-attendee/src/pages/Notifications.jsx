import { ArrowLeft, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Notifications() {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Notificaciones</h1>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="glass-card" style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.2)', padding: '12px', borderRadius: '12px' }}>
            <Bell size={20} color="var(--secondary)" />
          </div>
          <div>
            <h4 style={{ fontSize: '16px', marginBottom: '4px' }}>¡El evento se acerca!</h4>
            <p style={{ color: 'var(--text-soft)', fontSize: '14px', lineHeight: 1.4 }}>Faltan solo 2 días para el Festival de la Primavera. Asegúrate de tener tu QR a mano.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
