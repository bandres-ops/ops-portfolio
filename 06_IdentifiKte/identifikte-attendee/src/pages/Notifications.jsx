import { BellOff, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../components/layout/MobileShell';
import { EmptyState } from '../components/ui/EmptyState';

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

      <EmptyState 
        icon={BellOff}
        title="Sin notificaciones"
        message="Aquí aparecerán alertas importantes sobre tus eventos, como cambios de horario o anuncios de los organizadores."
      />
    </div>
  );
}
