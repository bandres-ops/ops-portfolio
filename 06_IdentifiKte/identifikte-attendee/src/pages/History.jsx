import { ArrowLeft, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export default function History() {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Historial</h1>
      </header>

      <EmptyState 
        icon={Clock}
        title="Sin historial"
        message="Aún no has asistido a ningún evento. Tu historial de festivales y shows pasados aparecerá aquí."
      />
    </div>
  );
}
