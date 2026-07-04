import { Share2, Download, QrCode, Copy, Calendar, MapPin, Building, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import { EmptyState } from '../components/ui/EmptyState';
import { useRef, useState, useEffect } from 'react';
import * as htmlToImage from 'html-to-image';
import api from '../services/api';

export default function Wallet() {
  const { user } = useAuth();
  const ticketRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeRegistrations, setActiveRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTickets = async () => {
      try {
        const { data } = await api.get('/api/attendee/profile/history');
        // use activeTickets and map them as expected
        const tickets = data?.data?.activeTickets || [];
        // The API returns event_name, start_date, location inside the ticket object directly
        // So we need to format it to match the expected structure: r.Event.name
        const formatted = tickets.map(t => ({
          ...t,
          qr_payload: t.qr_payload,
          Event: {
            name: t.event_name,
            start_date: t.start_date,
            location: t.location
          }
        }));
        setActiveRegistrations(formatted);
      } catch (err) {
        console.error('Error fetching tickets', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTickets();
  }, []);

  const activeReg = activeRegistrations[currentIndex];

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % activeRegistrations.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + activeRegistrations.length) % activeRegistrations.length);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Entrada para ${activeReg.Event?.name || 'Evento'}`,
          text: `Mi entrada para ${activeReg.Event?.name || 'Evento'}. Código: ${activeReg.id.slice(0, 13).toUpperCase()}`,
        });
      } catch (error) {
        console.error('Error sharing:', error);
      }
    } else {
      handleCopyCode();
    }
  };

  const handleDownload = async () => {
    if (ticketRef.current && !isDownloading) {
      setIsDownloading(true);
      try {
        const dataUrl = await htmlToImage.toPng(ticketRef.current, { quality: 1, pixelRatio: 2 });
        const link = document.createElement('a');
        link.download = `entrada-${activeReg.Event?.name?.replace(/\s+/g, '-').toLowerCase() || 'evento'}.png`;
        link.href = dataUrl;
        link.click();
      } catch (err) {
        console.error('Error downloading ticket', err);
        alert('Hubo un error al descargar la entrada.');
      } finally {
        setIsDownloading(false);
      }
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeReg.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Fecha a confirmar';
    return new Intl.DateTimeFormat('es-AR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    }).format(new Date(dateStr));
  };
  
  const formatLocation = (loc) => {
    if (!loc) return 'Ubicación a confirmar';
    if (typeof loc === 'string') return loc;
    return loc.name || loc.address || 'Ubicación a confirmar';
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'paid': return 'bg-semantic-success text-semantic-success-dark';
      case 'pending': return 'bg-semantic-warning text-semantic-warning-dark';
      case 'cancelled': return 'bg-semantic-error text-semantic-error-dark';
      default: return 'bg-surface-overlay text-text-secondary';
    }
  };

  const getStatusText = (status) => {
    switch (status?.toLowerCase()) {
      case 'paid': return 'Pagado';
      case 'pending': return 'Pendiente';
      case 'cancelled': return 'Cancelado';
      default: return status || 'Activo';
    }
  };

  return (
    <MobileShell>
      {loading ? (
        <div className="p-8 text-center"><p className="text-text-secondary font-bold">Cargando tus entradas...</p></div>
      ) : !activeReg ? (
        <EmptyState 
          icon={QrCode}
          title="Sin Entradas Activas"
          message="No tienes ningún código QR para mostrar en este momento. Compra o solicita una entrada para ver tu código de acceso."
        />
      ) : (
        <div className="flex flex-col items-center pb-8">
          <div className="text-center mb-6 w-full flex flex-col items-center relative">
            <h2 className="text-sm font-semibold tracking-widest text-brand-primary uppercase mb-1">Tu Entrada Oficial</h2>
            
            <div className="flex items-center justify-between w-full px-2 mb-3">
              {activeRegistrations.length > 1 ? (
                <button onClick={handlePrev} className="p-2 text-text-secondary hover:text-text-primary bg-surface-overlay rounded-full transition-colors">
                  <ChevronLeft size={24} />
                </button>
              ) : <div className="w-10"></div>}
              
              <h1 className="text-3xl font-black text-text-primary leading-tight text-center flex-1 px-2 line-clamp-2">
                {activeReg.Event?.name || 'Evento'}
              </h1>

              {activeRegistrations.length > 1 ? (
                <button onClick={handleNext} className="p-2 text-text-secondary hover:text-text-primary bg-surface-overlay rounded-full transition-colors">
                  <ChevronRight size={24} />
                </button>
              ) : <div className="w-10"></div>}
            </div>

            <div className={`inline-flex items-center px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest ${getStatusColor(activeReg.payment_status || activeReg.status)}`}>
              {getStatusText(activeReg.payment_status || activeReg.status)}
            </div>
            
            {activeRegistrations.length > 1 && (
              <div className="flex gap-1.5 mt-4">
                {activeRegistrations.map((_, idx) => (
                  <div key={idx} className={`h-1.5 rounded-full transition-all ${idx === currentIndex ? 'w-4 bg-brand-primary' : 'w-1.5 bg-border-strong'}`} />
                ))}
              </div>
            )}
          </div>

          <div 
            ref={ticketRef}
            className="w-full max-w-sm bg-[#ffffff] text-[#0f172a] rounded-[2rem] p-8 shadow-[0_20px_60px_-15px_rgba(34,197,94,0.3)] mb-8 relative overflow-hidden"
          >
            {/* Ticket visual elements */}
            <div className="absolute top-0 left-0 w-full h-3 bg-brand-primary"></div>
            <div className="absolute top-1/2 -left-4 w-8 h-8 bg-surface-base rounded-full shadow-inner transform -translate-y-1/2"></div>
            <div className="absolute top-1/2 -right-4 w-8 h-8 bg-surface-base rounded-full shadow-inner transform -translate-y-1/2"></div>
            <div className="absolute top-1/2 left-4 right-4 h-0 border-t-2 border-dashed border-border-default transform -translate-y-1/2 opacity-30"></div>

            <div className="mb-8 text-center pt-2">
              <h2 className="text-2xl font-black mb-1">Pase de Acceso</h2>
              <p className="text-text-secondary text-sm font-medium">Presenta este QR al ingresar</p>
            </div>
            
            <div className="flex justify-center mb-8 relative z-10">
              <div className="p-4 bg-white rounded-2xl shadow-sm border border-border-default/50">
                <QRCodeSVG value={activeReg.qr_payload || activeReg.id} size={220} level="H" includeMargin={false} />
              </div>
            </div>

            <div className="space-y-4 relative z-10">
              <div className="flex items-start gap-3">
                <Calendar size={18} className="text-brand-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">Fecha y Hora</p>
                  <p className="text-sm font-medium">{formatDate(activeReg.Event?.start_date)}</p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <MapPin size={18} className="text-brand-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">Ubicación</p>
                  <p className="text-sm font-medium">{formatLocation(activeReg.Event?.location)}</p>
                </div>
              </div>

              {activeReg.Event?.organization_name && (
                <div className="flex items-start gap-3">
                  <Building size={18} className="text-brand-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">Organiza</p>
                    <p className="text-sm font-medium">{activeReg.Event.organization_name}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 pt-6 border-t-2 border-solid border-border-default/20 text-center relative z-10">
              <p className="text-xl font-black">{activeReg.full_name || user?.fullName || 'Asistente'}</p>
              <p className="text-xs font-mono font-bold text-text-secondary mt-2 bg-surface-overlay inline-block px-3 py-1.5 rounded-lg border border-border-default/30">
                ID: {activeReg.id.slice(0, 13).toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex flex-col w-full max-w-sm gap-3">
            <div className="flex gap-3">
              <button 
                onClick={handleShare}
                className="flex-1 p-4 bg-surface-overlay hover:bg-surface-sunken transition-colors rounded-2xl flex items-center justify-center gap-2 text-sm font-bold border border-border-light/10"
              >
                <Share2 size={18} /> Compartir
              </button>
              <button 
                onClick={handleDownload}
                disabled={isDownloading}
                className="flex-1 p-4 bg-brand-primary hover:bg-brand-secondary text-[#0a0a0a] transition-colors rounded-2xl flex items-center justify-center gap-2 text-sm font-black disabled:opacity-50 shadow-[0_0_20px_rgba(34,197,94,0.3)]"
              >
                <Download size={18} /> {isDownloading ? 'Guardando...' : 'Descargar'}
              </button>
            </div>
            
            <button 
              onClick={handleCopyCode}
              className="w-full p-4 bg-surface-base hover:bg-surface-overlay transition-colors rounded-2xl flex items-center justify-center gap-2 text-sm font-bold border border-border-default/30"
            >
              {copied ? <CheckCircle2 size={18} className="text-brand-primary" /> : <Copy size={18} />}
              {copied ? '¡Código Copiado!' : 'Copiar ID del Ticket'}
            </button>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
