import { ArrowLeft, History as HistoryIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function History() {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Historial de Entradas</h1>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="glass-card" style={{ opacity: 0.7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <h4 style={{ fontSize: '18px' }}>Fiesta Fin de Año 2025</h4>
            <span style={{ fontSize: '12px', color: 'var(--text-soft)' }}>Utilizada</span>
          </div>
          <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>31 Dic 2025</p>
        </div>
      </div>
    </div>
  );
}
