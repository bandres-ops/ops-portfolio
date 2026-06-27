import { ArrowLeft, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Help() {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '24px', minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Ayuda</h1>
      </header>

      <div style={{ textAlign: 'center', marginTop: '48px' }}>
        <MessageCircle size={64} style={{ opacity: 0.2, margin: '0 auto 24px' }} />
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>¿Necesitas asistencia?</h3>
        <p style={{ color: 'var(--text-soft)', marginBottom: '32px' }}>Nuestro equipo de soporte está disponible 24/7 para ayudarte con tus entradas o pagos.</p>
        <button style={{ background: 'var(--primary)', padding: '16px 32px', borderRadius: '16px', fontWeight: 600 }}>
          Contactar Soporte
        </button>
      </div>
    </div>
  );
}
