import { useState, useEffect } from 'react';
import { CalendarX2, Compass } from 'lucide-react';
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
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    let mounted = true;
    const fetchEvents = async () => {
      try {
        setFetchError(false);
        const events = await getMyEvents();
        if (mounted) setRegistrations(events);
      } catch (error) {
        if (mounted) setFetchError(true);
        console.error('Error fetching events:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchEvents();
    return () => { mounted = false; };
  }, []);

  const upcomingRegistrations = registrations.filter((registration) => (
    !registration.event?.end || new Date(registration.event.end).getTime() >= Date.now()
  ));

  return (
    <MobileShell>
      <header className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-lg text-text-secondary">Hola,</h2>
          <h1 className="text-3xl font-bold text-text-primary">{user?.fullName?.split(' ')[0] || 'Asistente'}</h1>
        </div>
      </header>

      <section className="mb-8">
        <div className="mb-4 flex items-center justify-between gap-3"><h3 className="text-xl font-bold">Mis eventos</h3><Link to="/explore" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-brand-primary"><Compass size={16} /> Explorar</Link></div>
        
        {loading ? (
          <div className="flex flex-col gap-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : fetchError ? (
          <EmptyState icon={CalendarX2} title="No se pudieron cargar tus eventos" message="Intenta nuevamente cuando tengas conexión." />
        ) : upcomingRegistrations.length === 0 ? (
          <EmptyState 
            icon={CalendarX2} 
            title="Sin próximos eventos" 
            message="No tienes ningún evento próximo en tu agenda. ¡Explora nuevos festivales y vuelve pronto!"
          />
        ) : (
          <div className="flex flex-col gap-4">
            {upcomingRegistrations.map((reg) => (
              <Link 
                to={`/events/${reg.registrationId}`}
                key={reg.registrationId}
                className="block group rounded-2xl focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 outline-none"
                aria-label={`Ver detalles del evento ${reg.event?.name || 'Evento'}`}
              >
                <Card className="p-0 overflow-hidden hover:border-brand-primary transition-colors">
                  <div 
                    className="h-40 w-full bg-cover bg-center" 
                    style={reg.event?.coverImage ? { backgroundImage: `linear-gradient(to bottom, transparent, var(--color-surface-base)), url("${reg.event.coverImage}")` } : undefined}
                  />
                  <div className="p-5">
                    <span className="text-brand-primary text-sm font-semibold tracking-wide uppercase">ENTRADA: {reg.registrationStatus}</span>
                    <h4 className="text-2xl font-bold mt-1 mb-1">{reg.event?.name || 'Evento'}</h4>
                    {reg.organization?.name && <p className="text-xs text-text-muted">{reg.organization.name}</p>}
                    <p className="text-text-secondary text-sm">{reg.event?.location || 'Ubicación'}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {!loading && !fetchError && upcomingRegistrations.length > 0 && (
        <section>
          <h3 className="text-xl font-bold mb-4">Tus Entradas Activas</h3>
          <div className="flex flex-col gap-3">
            {upcomingRegistrations.map(reg => (
              <Card key={reg.registrationId} className="flex justify-between items-center p-4">
                <div>
                  <h4 className="text-lg font-bold mb-1">{reg.event?.name || 'Evento'}</h4>
                  <p className="text-text-secondary text-sm">Entrada {reg.registrationStatus}</p>
                </div>
                <Link 
                  to="/wallet" 
                  className="text-brand-primary hover:text-brand-secondary font-bold text-sm p-2 rounded-lg focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                  aria-label={`Abrir entrada para ${reg.event?.name || 'Evento'}`}
                >
                  Ver QR
                </Link>
              </Card>
            ))}
          </div>
        </section>
      )}
    </MobileShell>
  );
}
