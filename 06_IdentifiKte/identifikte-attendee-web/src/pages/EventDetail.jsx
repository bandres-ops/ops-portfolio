import { useState, useEffect } from 'react';
import { MapPin, Calendar, ArrowLeft, QrCode } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getEventDetail, getPublicEventPage } from '../services/attendeeService';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { HelpBlock } from '../components/ui/HelpBlock';

export default function EventDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState(null);
  const [publicPage, setPublicPage] = useState(null);

  useEffect(() => {
    let mounted = true;
    const fetchEvent = async () => {
      try {
        const data = await getEventDetail(id);
        if (mounted) setEvent(data);
        if (data?.publicPageSlug) {
          const page = await getPublicEventPage(data.publicPageSlug);
          if (mounted) setPublicPage(page);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchEvent();
    return () => { mounted = false; };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-6 pb-24">
        <Skeleton className="h-[300px] w-full mb-6 rounded-3xl" />
        <Skeleton className="h-10 w-4/5 mb-4 rounded-xl" />
        <Skeleton className="h-5 w-3/5 mb-8 rounded-lg" />
        <div className="flex gap-4">
           <Skeleton className="h-20 flex-1 rounded-2xl" />
           <Skeleton className="h-20 flex-1 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-background p-6 flex flex-col">
        <button 
          onClick={() => navigate(-1)} 
          className="self-start p-3 bg-surface hover:bg-surface-sunken text-text-primary rounded-full transition-colors mb-6"
        >
          <ArrowLeft size={24} />
        </button>
        <div className="flex-1 flex items-center justify-center">
          <EmptyState icon={Calendar} title="Evento no encontrado" message="No pudimos cargar la información de este evento." />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-[90px]">
      <div 
        className="relative h-[300px] bg-cover bg-center" 
        style={event.coverImage ? { backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.3), var(--color-surface-base)), url(${event.coverImage})` } : undefined}
      >
        <button 
          onClick={() => navigate(-1)} 
          className="absolute top-6 left-6 p-3 bg-black/40 text-white rounded-full backdrop-blur-md hover:bg-black/60 transition-colors" 
          aria-label="Volver"
        >
          <ArrowLeft size={24} />
        </button>
      </div>

      <div className="p-6 -mt-10 relative z-10">
          <div className="animate-in fade-in duration-300">
            <span className="inline-block bg-semantic-success/20 text-success px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-2">
              ACTIVO
            </span>
            <h1 className="text-3xl font-bold text-text-primary mb-4">{event.name}</h1>
            
            <div className="flex flex-col gap-3 mb-8">
              <div className="flex items-center gap-3 text-text-secondary">
                <Calendar size={20} className="text-brand-primary" />
                <span className="text-sm font-medium">{new Date(event.startDate).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center gap-3 text-text-secondary">
                <MapPin size={20} className="text-brand-primary" />
                <span className="text-sm font-medium">{typeof event.location === 'string' ? event.location : event.location?.name || event.location?.address || 'Ubicación a confirmar'}</span>
              </div>
            </div>

            {publicPage && (
              <section className="mt-8 rounded-2xl border border-border-default p-5" aria-label="Información oficial del evento">
                <h2 className="text-xl font-bold text-text-primary mb-4">Información oficial</h2>
                {publicPage.schedule?.length > 0 && <ul className="mb-4 space-y-2">{publicPage.schedule.map((item, index) => <li key={`${item.label}-${index}`}><strong>{item.label}</strong>{item.time ? ` · ${item.time}` : ''}{item.description ? ` — ${item.description}` : ''}</li>)}</ul>}
                {publicPage.points?.length > 0 && <div className="mb-4"><h3 className="font-semibold">Puntos del evento</h3><ul>{publicPage.points.map((point) => <li key={point.id}>{point.name}{point.publicDescription ? ` — ${point.publicDescription}` : ''}</li>)}</ul></div>}
                {publicPage.contacts?.length > 0 && <div className="mb-4"><h3 className="font-semibold">Contactos oficiales</h3><ul>{publicPage.contacts.map((contact) => <li key={contact.id}>{contact.label}: {contact.phone}</li>)}</ul></div>}
                {publicPage.announcements?.length > 0 && <div><h3 className="font-semibold">Avisos</h3><ul>{publicPage.announcements.map((notice) => <li key={notice.id}><strong>{notice.title}</strong> — {notice.message}</li>)}</ul></div>}
              </section>
            )}

            <div className="mt-8">
              <h3 className="text-xl font-bold text-text-primary mb-4">Tu Entrada</h3>
              <Link 
                to="/wallet" 
                className="flex justify-between items-center bg-gradient-to-r from-brand-primary to-brand-secondary p-5 rounded-3xl text-text-inverse shadow-xl hover:opacity-90 transition-opacity"
              >
                <div>
                  <p className="font-bold text-lg">Ver Código QR</p>
                  <span className="text-sm font-medium text-white/80">Listo para escanear</span>
                </div>
                <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm">
                  <QrCode size={32} className="text-white" />
                </div>
              </Link>
            </div>
            
            <HelpBlock event={event} />
          </div>
      </div>
    </div>
  );
}
