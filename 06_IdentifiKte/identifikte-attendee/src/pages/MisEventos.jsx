import { useState, useEffect } from 'react';
import { Search, CalendarX2 } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Link } from 'react-router-dom';
import { getMyEvents } from '../services/attendeeService';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

export default function MisEventos() {
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);

  useEffect(() => {
    let mounted = true;
    const fetchEvents = async () => {
      try {
        const events = await getMyEvents();
        if (mounted) setRegistrations(events);
      } catch (error) {
        console.error('Error fetching events:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchEvents();
    return () => { mounted = false; };
  }, []);

  return (
    <MobileShell>
      <header style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', marginBottom: '16px' }}>Eventos</h1>
        
        <div style={{ position: 'relative' }}>
          <Search size={20} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-soft)' }} />
          <input type="text" placeholder="Buscar festivales, shows..." style={{ width: '100%', padding: '16px 16px 16px 48px', borderRadius: '16px', border: '1px solid var(--border)', background: 'var(--surface-glass-dark)', color: 'white' }} />
        </div>
      </header>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '8px' }}>
        <button style={{ padding: '8px 16px', background: 'var(--primary)', borderRadius: '20px', whiteSpace: 'nowrap' }}>Mis Entradas</button>
        <button style={{ padding: '8px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '20px', whiteSpace: 'nowrap' }}>Próximos</button>
        <button style={{ padding: '8px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '20px', whiteSpace: 'nowrap' }}>Pasados</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : registrations.length === 0 ? (
          <EmptyState 
            icon={CalendarX2} 
            title="Sin eventos registrados" 
            message="No encontramos entradas asociadas a tu cuenta. ¡Busca tu próximo festival!"
          />
        ) : (
          registrations.map(reg => (
            <Link to={`/events/${reg.eventId}`} key={reg.id} className="glass-card" style={{ padding: 0, overflow: 'hidden', display: 'block', textDecoration: 'none', color: 'inherit' }}>
              <div style={{ height: '140px', background: 'linear-gradient(to bottom, transparent, #0a0a0a), url("https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800") center/cover' }}></div>
              <div style={{ padding: '20px' }}>
                <span style={{ color: 'var(--primary)', fontSize: '14px', fontWeight: 600 }}>TICKET {reg.status}</span>
                <h4 style={{ fontSize: '20px', margin: '4px 0' }}>{reg.Event?.name || 'Evento'}</h4>
                <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>{reg.Event?.location || 'Ubicación'}</p>
              </div>
            </Link>
          ))
        )}
      </div>
    </MobileShell>
  );
}
