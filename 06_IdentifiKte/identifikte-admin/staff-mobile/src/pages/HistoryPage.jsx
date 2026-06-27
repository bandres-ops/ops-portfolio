import { useParams } from 'react-router-dom';
import { History, CheckCircle2, Clock3 } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';

export default function HistoryPage() {
  const { eventId } = useParams();

  return (
    <MobileShell eventId={eventId}>
      <section className="hero-panel" style={{ background: 'rgba(56, 189, 248, 0.1)', borderRadius: '32px' }}>
        <div className="hero-glow hero-glow-a" />
        <div className="hero-copy">
          <div className="hero-chip">
            <History size={14} /> Historial Local
          </div>
          <h2 style={{ fontSize: '24px' }}>Escaneos Recientes</h2>
          <p>Esta lista contiene los últimos códigos verificados en este dispositivo.</p>
        </div>
      </section>

      <div className="results-stack" style={{ marginTop: '16px' }}>
        <div className="empty-card-mobile" style={{ borderRadius: '32px', background: 'var(--surface)' }}>
          <Clock3 size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
          <div>Aún no has escaneado códigos durante esta sesión.</div>
        </div>
      </div>
    </MobileShell>
  );
}
