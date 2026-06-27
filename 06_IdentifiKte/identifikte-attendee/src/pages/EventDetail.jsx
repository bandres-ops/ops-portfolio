import { useState, useEffect } from 'react';
import { MapPin, Calendar, ArrowLeft, QrCode, Clock, Map } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getEventDetail } from '../services/attendeeService';
import { SkeletonBox } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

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
      <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '24px' }}>
        <SkeletonBox style={{ height: '300px', width: '100%', marginBottom: '24px', borderRadius: '24px' }} />
        <SkeletonBox style={{ height: '40px', width: '80%', marginBottom: '16px' }} />
        <SkeletonBox style={{ height: '20px', width: '60%', marginBottom: '32px' }} />
        <div style={{ display: 'flex', gap: '16px' }}>
           <SkeletonBox style={{ height: '80px', flex: 1 }} />
           <SkeletonBox style={{ height: '80px', flex: 1 }} />
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '24px' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'var(--surface-glass-dark)', padding: '12px', borderRadius: '50%', marginBottom: '24px' }}>
          <ArrowLeft size={24} />
        </button>
        <EmptyState icon={Calendar} title="Evento no encontrado" message="No pudimos cargar la información de este evento." />
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', paddingBottom: '90px' }}>
      <div style={{ height: '300px', background: `linear-gradient(to bottom, rgba(0,0,0,0.2), #000), url(${event.settings?.coverImage || 'https://images.unsplash.com/photo-1540039155732-68ee23e15b51?auto=format&fit=crop&q=80&w=800'}) center/cover`, position: 'relative' }}>
        <button onClick={() => navigate(-1)} style={{ position: 'absolute', top: '24px', left: '24px', background: 'rgba(0,0,0,0.5)', padding: '12px', borderRadius: '50%', backdropFilter: 'blur(10px)' }} aria-label="Volver">
          <ArrowLeft size={24} />
        </button>
      </div>

      <div style={{ padding: '24px', marginTop: '-40px', position: 'relative', zIndex: 10 }}>
        <div style={{ display: 'flex', background: 'var(--surface-glass-dark)', borderRadius: '16px', padding: '4px', marginBottom: '24px' }}>
          <button onClick={() => setActiveTab('info')} style={{ flex: 1, padding: '12px', borderRadius: '12px', background: activeTab === 'info' ? 'var(--primary)' : 'transparent', fontWeight: activeTab === 'info' ? 600 : 400 }}>Info</button>
          <button onClick={() => setActiveTab('schedule')} style={{ flex: 1, padding: '12px', borderRadius: '12px', background: activeTab === 'schedule' ? 'var(--primary)' : 'transparent', fontWeight: activeTab === 'schedule' ? 600 : 400 }}>Horarios</button>
          <button onClick={() => setActiveTab('map')} style={{ flex: 1, padding: '12px', borderRadius: '12px', background: activeTab === 'map' ? 'var(--primary)' : 'transparent', fontWeight: activeTab === 'map' ? 600 : 400 }}>Mapa</button>
        </div>

        {activeTab === 'info' && (
          <div>
            <span style={{ background: 'var(--primary)', padding: '4px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: 700 }}>ACTIVO</span>
            <h1 style={{ fontSize: '32px', margin: '12px 0' }}>{event.name}</h1>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '32px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-soft)' }}>
                <Calendar size={20} color="var(--primary)" />
                <span>{new Date(event.startDate).toLocaleDateString()}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-soft)' }}>
                <MapPin size={20} color="var(--primary)" />
                <span>{event.location}</span>
              </div>
            </div>

            <div style={{ marginTop: '32px' }}>
              <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Tu Entrada</h3>
              <Link to="/wallet" style={{ display: 'block', background: 'linear-gradient(to right, var(--primary), var(--secondary))', padding: '20px', borderRadius: '24px', textDecoration: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'white' }}>
                <div>
                  <p style={{ fontWeight: 600, fontSize: '18px' }}>Ver Código QR</p>
                  <span style={{ fontSize: '14px', opacity: 0.8 }}>Listo para escanear</span>
                </div>
                <QrCode size={32} />
              </Link>
            </div>
          </div>
        )}

        {activeTab === 'schedule' && (
          <div>
            <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Cronograma</h3>
            <EmptyState icon={Clock} title="Próximamente" message="El cronograma de este evento aún no está publicado." />
          </div>
        )}

        {activeTab === 'map' && (
          <div>
            <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Ubicaciones</h3>
            <EmptyState icon={Map} title="Próximamente" message="El mapa interactivo se habilitará cerca de la fecha." />
          </div>
        )}
      </div>
    </div>
  );
}
