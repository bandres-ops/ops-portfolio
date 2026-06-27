import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Settings() {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Configuración</h1>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h4 style={{ fontSize: '16px' }}>Notificaciones Push</h4>
            <p style={{ color: 'var(--text-soft)', fontSize: '12px' }}>Avisos de tus eventos</p>
          </div>
          <input type="checkbox" defaultChecked style={{ width: '24px', height: '24px' }} />
        </div>
        
        <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h4 style={{ fontSize: '16px' }}>Modo Oscuro</h4>
            <p style={{ color: 'var(--text-soft)', fontSize: '12px' }}>Obligar modo noche</p>
          </div>
          <input type="checkbox" defaultChecked style={{ width: '24px', height: '24px' }} />
        </div>
      </div>
    </div>
  );
}
