import { Share2, Download, QrCode, Copy, Calendar, MapPin, Building, CheckCircle2, X, CalendarPlus, Map } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { EmptyState } from '../components/ui/EmptyState';
import { useRef, useState, useEffect } from 'react';
import * as htmlToImage from 'html-to-image';
import api from '../services/api';

export default function Wallet() {
  const { user } = useAuth();
  const ticketRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [activeRegistrations, setActiveRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTickets = async () => {
      try {
        const { data } = await api.get('/api/attendee/profile/history');
        const tickets = data?.data?.activeTickets || [];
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

  const handleShare = async (ticket) => {
    const text = `Mi entrada para ${ticket.Event?.name || 'Evento'}. Código: ${ticket.id.slice(0, 13).toUpperCase()}`;
    const url = window.location.href;
    
    let shareData = {
      title: `Entrada para ${ticket.Event?.name || 'Evento'}`,
      text: text,
      url: url,
    };

    const canvas = document.getElementById(`qr-canvas-${ticket.id}`);
    if (canvas && navigator.canShare) {
      try {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          const file = new File([blob], `qr-${ticket.id.slice(0, 8)}.png`, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            shareData.files = [file];
          }
        }
      } catch (err) {
        console.warn('Could not generate image for sharing', err);
      }
    }

    if (navigator.share && navigator.canShare && navigator.canShare({ title: shareData.title, url: shareData.url })) {
      try {
        await navigator.share(shareData);
      } catch (error) {
        if (error.name !== 'AbortError') {
          fallbackShare(url);
        }
      }
    } else {
      fallbackShare(url);
    }
  };

  const fallbackShare = (url) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      alert('¡Enlace de tus entradas copiado al portapapeles!');
    }).catch(() => {
      alert('No se pudo copiar el enlace.');
    });
  };

  const handleCalendar = (ticket) => {
    const eventName = ticket.Event?.name || 'Evento IdentifiKte';
    const loc = ticket.Event?.location;
    const locationStr = typeof loc === 'string' ? loc : (loc?.name || loc?.address || '');
    
    if (!ticket.Event?.start_date) {
      alert('La fecha del evento aún no está definida.');
      return;
    }

    const startDate = new Date(ticket.Event.start_date);
    const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);

    const formatICSDate = (date) => {
      return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//IdentifiKte//ES',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `SUMMARY:${eventName}`,
      `DTSTART:${formatICSDate(startDate)}`,
      `DTEND:${formatICSDate(endDate)}`,
      `LOCATION:${locationStr}`,
      `DESCRIPTION:Tu entrada para el evento. Presenta el QR en puerta.\\nID: ${ticket.id.slice(0, 13).toUpperCase()}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `evento-${eventName.replace(/\\s+/g, '-').toLowerCase()}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDirections = (ticket) => {
    const loc = ticket.Event?.location;
    const locationStr = typeof loc === 'string' ? loc : (loc?.name || loc?.address || '');
    if (!locationStr) {
      alert('La ubicación no está definida para este evento.');
      return;
    }

    const encodedLoc = encodeURIComponent(locationStr);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    
    if (isIOS) {
      window.open(`maps://?q=${encodedLoc}`, '_blank');
    } else {
      window.open(`https://www.google.com/maps/search/?api=1&query=${encodedLoc}`, '_blank');
    }
  };

  const handleDownload = async (ticket) => {
    if (ticketRef.current && !isDownloading) {
      setIsDownloading(true);
      try {
        const dataUrl = await htmlToImage.toPng(ticketRef.current, { quality: 1, pixelRatio: 2 });
        const link = document.createElement('a');
        link.download = `entrada-${ticket.Event?.name?.replace(/\\s+/g, '-').toLowerCase() || 'evento'}.png`;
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

  const handleCopyCode = (ticket) => {
    navigator.clipboard.writeText(ticket.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Fecha a confirmar';
    return new Intl.DateTimeFormat('es-AR', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    }).format(new Date(dateStr));
  };
  
  const formatLocation = (loc) => {
    if (!loc) return 'Ubicación a confirmar';
    if (typeof loc === 'string') return loc;
    return loc.name || loc.address || 'Ubicación a confirmar';
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'paid': return 'bg-semantic-success/20 text-semantic-success border-semantic-success/30';
      case 'pending': return 'bg-semantic-warning/20 text-semantic-warning border-semantic-warning/30';
      case 'cancelled': return 'bg-semantic-error/20 text-semantic-error border-semantic-error/30';
      default: return 'bg-surface-overlay text-text-secondary border-border-default/30';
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
      ) : activeRegistrations.length === 0 ? (
        <EmptyState 
          icon={QrCode}
          title="Sin Entradas Activas"
          message="No tienes ningún código QR para mostrar en este momento. Compra o solicita una entrada para ver tu código de acceso."
        />
      ) : (
        <div className="flex flex-col pb-8 px-4 w-full max-w-md mx-auto">
          <h1 className="text-2xl font-black mb-6">Tus Entradas</h1>
          
          <div className="flex flex-col gap-4">
            {activeRegistrations.map((ticket) => (
              <div key={ticket.id} className="bg-surface-base border border-border-default/40 rounded-2xl p-5 shadow-lg flex flex-col relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1.5 h-full bg-brand-primary"></div>
                <div className="flex justify-between items-start mb-3">
                  <h2 className="text-lg font-bold line-clamp-2 leading-tight pr-2">{ticket.Event?.name || 'Evento'}</h2>
                  <div className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${getStatusColor(ticket.payment_status || ticket.status)}`}>
                    {getStatusText(ticket.payment_status || ticket.status)}
                  </div>
                </div>

                {/* Hidden canvas for share fallback */}
                <div className="hidden">
                  <QRCodeCanvas id={`qr-canvas-${ticket.id}`} value={ticket.qr_payload || ticket.id} size={512} level="H" />
                </div>
                
                <div className="space-y-2 mb-5">
                  <div className="flex items-center gap-2 text-text-secondary">
                    <Calendar size={14} className="shrink-0 text-brand-primary" />
                    <span className="text-sm font-medium truncate">{formatDate(ticket.Event?.start_date)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-text-secondary">
                    <MapPin size={14} className="shrink-0 text-brand-primary" />
                    <span className="text-sm font-medium truncate">{formatLocation(ticket.Event?.location)}</span>
                  </div>
                </div>

                <div className="flex gap-2 mt-auto">
                  <button 
                    onClick={() => setSelectedTicket(ticket)}
                    className="flex-1 py-3 bg-brand-primary hover:bg-brand-secondary text-[#0a0a0a] rounded-xl font-bold text-sm transition-colors flex justify-center items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-offset-2 outline-none"
                    aria-label="Abrir código QR de entrada"
                  >
                    <QrCode size={18} /> Ver Entrada
                  </button>
                  {ticket.Event?.location && (
                    <button 
                      onClick={() => handleDirections(ticket)}
                      className="p-3 bg-surface-overlay hover:bg-surface-sunken rounded-xl text-text-secondary transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                      title="Cómo llegar"
                      aria-label="Abrir cómo llegar en mapas"
                    >
                      <Map size={18} />
                    </button>
                  )}
                  <button 
                    onClick={() => handleCalendar(ticket)}
                    className="p-3 bg-surface-overlay hover:bg-surface-sunken rounded-xl text-text-secondary transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                    title="Agregar al Calendario"
                    aria-label="Agregar al Calendario"
                  >
                    <CalendarPlus size={18} />
                  </button>
                  <button 
                    onClick={() => handleShare(ticket)}
                    className="p-3 bg-surface-overlay hover:bg-surface-sunken rounded-xl text-text-secondary transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                    title="Compartir"
                    aria-label="Compartir entrada"
                  >
                    <Share2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* QR Modal Overlay */}
      {selectedTicket && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <div 
            ref={ticketRef}
            className="w-full max-w-sm bg-[#ffffff] text-[#0f172a] rounded-[2rem] p-8 shadow-[0_20px_60px_-15px_rgba(34,197,94,0.3)] relative overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <button 
              onClick={() => setSelectedTicket(null)}
              className="absolute top-4 right-4 p-2.5 text-text-secondary hover:text-[#0f172a] hover:bg-black/5 rounded-full transition-colors z-20 focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
              aria-label="Cerrar ventana"
            >
              <X size={24} />
            </button>

            <div className="absolute top-0 left-0 w-full h-3 bg-brand-primary"></div>
            <div className="absolute top-[55%] -left-4 w-8 h-8 bg-black/80 rounded-full transform -translate-y-1/2"></div>
            <div className="absolute top-[55%] -right-4 w-8 h-8 bg-black/80 rounded-full transform -translate-y-1/2"></div>
            <div className="absolute top-[55%] left-4 right-4 h-0 border-t-2 border-dashed border-border-default transform -translate-y-1/2 opacity-30"></div>

            <div className="mb-6 text-center pt-2">
              <h2 id="modal-title" className="text-xl font-black leading-tight line-clamp-2">{selectedTicket.Event?.name || 'Evento'}</h2>
              <p className="text-text-secondary text-xs font-medium mt-1">Presenta este QR al ingresar</p>
            </div>
            
            <div className="flex justify-center mb-8 relative z-10">
              <div className="p-4 bg-white rounded-2xl shadow-sm border border-border-default/50" aria-label={`Código QR para entrada ${selectedTicket.id.slice(0, 13)}`}>
                <QRCodeSVG value={selectedTicket.qr_payload || selectedTicket.id} size={220} level="H" includeMargin={false} />
              </div>
            </div>

            <div className="mt-8 pt-6 border-t-2 border-solid border-border-default/20 text-center relative z-10">
              <p className="text-lg font-black truncate">{selectedTicket.full_name || user?.fullName || 'Asistente'}</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <p className="text-xs font-mono font-bold text-text-secondary bg-black/5 inline-block px-3 py-1.5 rounded-lg" aria-label={`ID de entrada: ${selectedTicket.id.slice(0, 13)}`}>
                  ID: {selectedTicket.id.slice(0, 13).toUpperCase()}
                </p>
                <button 
                  onClick={() => handleCopyCode(selectedTicket)}
                  className="p-2.5 text-text-secondary hover:text-brand-primary transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary outline-none rounded-full"
                  title="Copiar Código"
                  aria-label="Copiar ID de la entrada"
                >
                  {copied ? <CheckCircle2 size={18} /> : <Copy size={18} />}
                </button>
              </div>
              <button
                onClick={() => handleDownload(selectedTicket)}
                disabled={isDownloading}
                className="w-full mt-4 py-3 bg-[#0a0a0a] hover:bg-black text-white rounded-xl font-bold text-sm transition-colors flex justify-center items-center gap-2 focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                aria-label="Descargar imagen de la entrada"
              >
                <Download size={18} /> {isDownloading ? 'Generando PNG...' : 'Descargar Pase (PNG)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
