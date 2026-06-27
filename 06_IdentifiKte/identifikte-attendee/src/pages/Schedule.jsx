import { ArrowLeft, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Schedule() {
  const navigate = useNavigate();

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '24px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ fontSize: '24px' }}>Cronograma</h1>
      </header>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '32px', overflowX: 'auto' }}>
        <button style={{ padding: '8px 16px', background: 'var(--primary)', borderRadius: '20px', fontWeight: 600 }}>Día 1</button>
        <button style={{ padding: '8px 16px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '20px', fontWeight: 600 }}>Día 2</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', position: 'relative', paddingLeft: '16px' }}>
        <div style={{ position: 'absolute', left: '23px', top: '0', bottom: '0', width: '2px', background: 'var(--surface)' }} />
        
        {['15:00', '17:30', '20:00', '23:30'].map((time, i) => (
          <div key={i} style={{ display: 'flex', gap: '24px', position: 'relative' }}>
            <div style={{ background: 'var(--bg)', border: '2px solid var(--primary)', width: '16px', height: '16px', borderRadius: '50%', position: 'absolute', left: '-1px', top: '4px', zIndex: 1 }} />
            <div style={{ flex: 1, paddingLeft: '24px' }}>
              <span style={{ color: 'var(--primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <Clock size={14} /> {time}
              </span>
              <div className="glass-card" style={{ padding: '16px' }}>
                <h4 style={{ fontSize: '18px', marginBottom: '4px' }}>Main Stage Artist {i+1}</h4>
                <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>Escenario Principal</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
