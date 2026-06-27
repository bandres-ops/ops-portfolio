import { Bell } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';

export default function Home() {
  const { user } = useAuth();
  
  // Extract active registrations
  const registrations = user?.Registrations || [];

  return (
    <MobileShell>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h2 style={{ fontSize: '18px', color: 'var(--text-soft)' }}>Hola,</h2>
          <h1 style={{ fontSize: '28px', color: 'var(--text)' }}>{user?.fullName?.split(' ')[0] || 'Asistente'}</h1>
        </div>
        <button style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%' }}>
          <Bell size={24} color="white" />
        </button>
      </header>

      <section style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Próximos Eventos</h3>
        {registrations.length === 0 ? (
          <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-soft)' }}>
            No tienes eventos próximos
          </div>
        ) : (
          registrations.map((reg) => (
            <Link to={`/events/${reg.eventId}`} key={reg.id} className="glass-card" style={{ padding: 0, overflow: 'hidden', display: 'block', textDecoration: 'none', color: 'inherit', marginBottom: '16px' }}>
              <div style={{ height: '160px', background: 'linear-gradient(to bottom, transparent, #0a0a0a), url("https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800") center/cover' }}></div>
              <div style={{ padding: '20px' }}>
                <span style={{ color: 'var(--primary)', fontSize: '14px', fontWeight: 600 }}>TICKET: {reg.status}</span>
                <h4 style={{ fontSize: '22px', margin: '4px 0' }}>{reg.Event?.name || 'Evento'}</h4>
                <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>{reg.Event?.location || 'Ubicación'}</p>
              </div>
            </Link>
          ))
        )}
      </section>

      {registrations.length > 0 && (
        <section>
          <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Tus Entradas Activas</h3>
          {registrations.map(reg => (
            <div key={reg.id} className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h4 style={{ fontSize: '18px', marginBottom: '4px' }}>{reg.Event?.name || 'Evento'}</h4>
                <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>Ticket {reg.status}</p>
              </div>
              <div style={{ background: 'rgba(16, 185, 129, 0.2)', color: 'var(--success)', padding: '8px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: 600 }}>
                {reg.id.slice(0, 8)}
              </div>
            </div>
          ))}
        </section>
      )}
    </MobileShell>
  );
}
