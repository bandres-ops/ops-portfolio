import { useState, useEffect } from 'react';
import { Bell, CalendarX2 } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { getMyEvents } from '../services/attendeeService';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Card } from '../components/ui/Card';

export default function Home() {
  const { user } = useAuth();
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
      <header className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-lg text-text-secondary">Hola,</h2>
          <h1 className="text-3xl font-bold text-text-primary">{user?.fullName?.split(' ')[0] || 'Asistente'}</h1>
        </div>
        <button className="p-3 rounded-full bg-surface-overlay hover:bg-surface-sunken transition-colors" aria-label="Notificaciones">
          <Bell size={24} className="text-text-primary" />
        </button>
      </header>

      <section className="mb-8">
        <h3 className="text-xl font-bold mb-4">Próximos Eventos</h3>
        
        {loading ? (
          <div className="flex flex-col gap-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : registrations.length === 0 ? (
          <EmptyState 
            icon={CalendarX2} 
            title="Sin próximos eventos" 
            message="No tienes ningún evento próximo en tu agenda. ¡Explora nuevos festivales y vuelve pronto!"
          />
        ) : (
          <div className="flex flex-col gap-4">
            {registrations.map((reg) => (
              <Link to={`/events/${reg.eventId}`} key={reg.id} className="block group">
                <Card className="p-0 overflow-hidden hover:border-brand-primary transition-colors">
                  <div 
                    className="h-40 w-full bg-cover bg-center" 
                    style={{ backgroundImage: 'linear-gradient(to bottom, transparent, var(--color-surface-base)), url("https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800")' }}
                  />
                  <div className="p-5">
                    <span className="text-brand-primary text-sm font-semibold tracking-wide uppercase">TICKET: {reg.status}</span>
                    <h4 className="text-2xl font-bold mt-1 mb-1">{reg.Event?.name || 'Evento'}</h4>
                    <p className="text-text-secondary text-sm">{reg.Event?.location || 'Ubicación'}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {!loading && registrations.length > 0 && (
        <section>
          <h3 className="text-xl font-bold mb-4">Tus Entradas Activas</h3>
          <div className="flex flex-col gap-3">
            {registrations.map(reg => (
              <Card key={reg.id} className="flex justify-between items-center p-4">
                <div>
                  <h4 className="text-lg font-bold mb-1">{reg.Event?.name || 'Evento'}</h4>
                  <p className="text-text-secondary text-sm">Ticket {reg.status}</p>
                </div>
                <div className="bg-semantic-success/20 text-semantic-success px-3 py-2 rounded-xl text-xs font-bold font-mono">
                  {reg.id.slice(0, 8)}
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </MobileShell>
  );
}
