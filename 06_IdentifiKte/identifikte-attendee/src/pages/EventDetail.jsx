import { useState, useEffect } from 'react';
import { MapPin, Calendar, ArrowLeft, QrCode, Clock, Map as MapIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getEventDetail } from '../services/attendeeService';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';

export default function EventDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('info');
  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState(null);

  useEffect(() => {
    let mounted = true;
    const fetchEvent = async () => {
      try {
        const data = await getEventDetail(id);
        if (mounted) setEvent(data);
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
      <div className="min-h-screen bg-surface-base p-6 pb-24">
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
      <div className="min-h-screen bg-surface-base p-6 flex flex-col">
        <button 
          onClick={() => navigate(-1)} 
          className="self-start p-3 bg-surface-overlay hover:bg-surface-sunken text-text-primary rounded-full transition-colors mb-6"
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
    <div className="min-h-screen bg-surface-base pb-[90px]">
      <div 
        className="relative h-[300px] bg-cover bg-center" 
        style={{ backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.3), var(--color-surface-base)), url(${event.settings?.coverImage || 'https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800'})` }}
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
        <div className="flex p-1 bg-surface-elevated border border-border-default rounded-2xl mb-6 shadow-sm">
          <button 
            onClick={() => setActiveTab('info')} 
            className={`flex-1 p-3 rounded-xl text-sm transition-all ${activeTab === 'info' ? 'bg-brand-primary text-text-inverse font-semibold shadow-md' : 'text-text-secondary hover:text-text-primary'}`}
          >
            Info
          </button>
          <button 
            onClick={() => setActiveTab('schedule')} 
            className={`flex-1 p-3 rounded-xl text-sm transition-all ${activeTab === 'schedule' ? 'bg-brand-primary text-text-inverse font-semibold shadow-md' : 'text-text-secondary hover:text-text-primary'}`}
          >
            Horarios
          </button>
          <button 
            onClick={() => setActiveTab('map')} 
            className={`flex-1 p-3 rounded-xl text-sm transition-all ${activeTab === 'map' ? 'bg-brand-primary text-text-inverse font-semibold shadow-md' : 'text-text-secondary hover:text-text-primary'}`}
          >
            Mapa
          </button>
        </div>

        {activeTab === 'info' && (
          <div className="animate-in fade-in duration-300">
            <span className="inline-block bg-semantic-success/20 text-semantic-success px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase mb-2">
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
                <span className="text-sm font-medium">{event.location}</span>
              </div>
            </div>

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
          </div>
        )}

        {activeTab === 'schedule' && (
          <div className="animate-in fade-in duration-300">
            <h3 className="text-xl font-bold text-text-primary mb-4">Cronograma</h3>
            <EmptyState icon={Clock} title="Próximamente" message="El cronograma de este evento aún no está publicado." />
          </div>
        )}

        {activeTab === 'map' && (
          <div className="animate-in fade-in duration-300">
            <h3 className="text-xl font-bold text-text-primary mb-4">Ubicaciones</h3>
            <EmptyState icon={MapIcon} title="Próximamente" message="El mapa interactivo se habilitará cerca de la fecha." />
          </div>
        )}
      </div>
    </div>
  );
}
