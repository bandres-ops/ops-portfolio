import { Share2, Download, QrCode, Copy, Calendar, MapPin, Building, CheckCircle2, X, CalendarPlus, Map, ArrowRightLeft, Send, Loader2 } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { EmptyState } from '../components/ui/EmptyState';
import { useRef, useState, useEffect } from 'react';
import * as htmlToImage from 'html-to-image';
import api from '../services/api';
import { isConnectivityFailure } from '../services/networkFailure';
import { cacheOfflineTicket, getOfflineTickets } from '../services/offlineWalletStore';
import { getEventDetail, getMyEvents } from '../services/attendeeService';
import { Skeleton } from '../components/ui/Skeleton';

export default function Wallet() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const ticketRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [allTickets, setAllTickets] = useState([]);
  const [walletFilter, setWalletFilter] = useState('all'); // FIX: default 'all' so pending payments are visible
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [transferTicket, setTransferTicket] = useState(null);
  const [transferEmail, setTransferEmail] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState(false);
  const toast = useToast();
  const [retryCount, setRetryCount] = useState(0);
  const [openingId, setOpeningId] = useState(null);
  const precachedRef = useRef(new Set());

  useEffect(() => {
    let active = true;
    const fetchTickets = async () => {
      setFetchError(false);
      try {
        const events = await getMyEvents();
        const formatted = events.map((entry) => {
          const event = entry.event || {};
          const isPast = event.end && new Date(event.end) < new Date();
          const t = {
            id: entry.registrationId,
            event_id: event.id,
            event_name: event.name,
            start_date: event.start,
            end_date: event.end,
            location: event.location,
            ticket_type: '',
            payment_status: entry.paymentStatus,
            checked_in: entry.registrationStatus === 'CHECKED_IN',
            pending_transfer_id: null,
            full_name: user?.fullName,
          };
          let _status;

          // FIX: correct precedence — refunded is its own state, not 'cancelled'
          if (['rejected', 'cancelled', 'charged_back'].includes(t.payment_status)) {
            _status = 'cancelled';
          } else if (t.payment_status === 'refunded') {
            _status = 'refunded';
          } else if (t.payment_status === 'pending') {
            _status = 'pending';
          } else if (t.payment_status === 'paid' && t.checked_in) {
            _status = 'used';
          } else if (t.payment_status === 'paid' && isPast) {
            _status = 'past';
          } else if (t.payment_status === 'paid') {
            _status = 'upcoming';
          } else {
            _status = 'unknown';
          }

          return { ...t, _status, qr_payload: null, Event: { name: t.event_name, start_date: t.start_date, end_date: t.end_date, location: t.location }, publicPageSlug: event.slug };
        });
        if (active) setAllTickets(formatted);
      } catch (err) {
        if (active && isConnectivityFailure(err)) {
          try {
            const offlineTickets = await getOfflineTickets({ ownerId: user?.id });
            if (offlineTickets.length > 0) {
              navigate('/wallet/offline', { replace: true });
              return;
            }
          } catch {
            // Offline storage is best-effort; keep the regular wallet error state.
          }
        }
        if (active) setFetchError(true); // FIX: surface error to user
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchTickets();
    return () => { active = false; };
  }, [retryCount, user?.id, navigate]);

  const persistOfflineTicket = (ticket, qrPayload) => {
    if (!qrPayload || !user?.id) return Promise.resolve();
    return cacheOfflineTicket({
      id: ticket.id,
      event_id: ticket.event_id,
      event_name: ticket.event_name,
      ticket_type: ticket.ticket_type,
      start_date: ticket.start_date,
      end_date: ticket.end_date,
      payment_status: ticket.payment_status,
      checked_in: ticket.checked_in,
      qr_payload: qrPayload,
    }, { userId: user.id });
  };

  // Precache the QR of valid (paid) tickets in the background so the offline
  // wallet is populated even for tickets the user never opened — otherwise the
  // attendee hits an empty "sin conexión" screen at the venue door. Best-effort
  // and online-only; validation of the QR still happens at the scanner.
  useEffect(() => {
    if (!user?.id) return undefined;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined;

    const pending = allTickets.filter(
      (t) => t._status === 'upcoming' && !t.qr_payload && !precachedRef.current.has(t.id)
    );
    if (pending.length === 0) return undefined;

    let cancelled = false;
    (async () => {
      for (const ticket of pending) {
        if (cancelled) break;
        precachedRef.current.add(ticket.id);
        try {
          const detail = await getEventDetail(ticket.id);
          const qrPayload = detail?.registration?.eventQr || null;
          if (!qrPayload) continue;
          if (!cancelled) {
            setAllTickets((current) => current.map((item) => (
              item.id === ticket.id ? { ...item, qr_payload: qrPayload } : item
            )));
          }
          await persistOfflineTicket(ticket, qrPayload);
        } catch {
          // Allow a retry on the next load if this one failed (e.g. flaky net).
          precachedRef.current.delete(ticket.id);
        }
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTickets, user?.id]);

  const handleOpenQr = async (ticket) => {
    if (openingId) return; // guard against double-tap
    // Open instantly if the QR was already precached for offline use.
    if (ticket.qr_payload) {
      setSelectedTicket(ticket);
      return;
    }
    setOpeningId(ticket.id);
    try {
      const detail = await getEventDetail(ticket.id);
      const qrPayload = detail?.registration?.eventQr || null;
      const enriched = { ...ticket, qr_payload: qrPayload };
      setSelectedTicket(enriched);
      setAllTickets((current) => current.map((item) => item.id === ticket.id ? enriched : item));
      if (qrPayload) {
        precachedRef.current.add(ticket.id);
        persistOfflineTicket(ticket, qrPayload).catch(() => {});
      }
    } catch {
      toast.error('No se pudo cargar el detalle de esta entrada.');
    } finally {
      setOpeningId(null);
    }
  };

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
      // FIX: use internal copied state toast instead of alert()
    }).catch(() => {
      // silently fail — browser will show its own feedback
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
    // FIX: use real event end_date instead of hardcoded +2h
    const endDate = ticket.Event.end_date
      ? new Date(ticket.Event.end_date)
      : new Date(startDate.getTime() + 2 * 60 * 60 * 1000);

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
        toast.error('Hubo un error al descargar la entrada.');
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

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!transferTicket || !transferEmail) return;
    setTransferLoading(true);
    try {
      await api.post('/api/attendee/profile/wallet/transfer/initiate', {
        ticket_id: transferTicket.id,
        to_email: transferEmail,
      });
      setTransferSuccess(true);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Error al iniciar la transferencia. Intenta de nuevo.';
      toast.error(msg);
    } finally {
      setTransferLoading(false);
    }
  };

  const closeTransferModal = () => {
    setTransferTicket(null);
    setTransferEmail('');
    setTransferSuccess(false);
    setTransferLoading(false);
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

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    return new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(dateStr));
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'upcoming': return 'bg-brand-primary/20 text-brand-primary border-brand-primary/30';
      case 'pending': return 'bg-semantic-warning/20 text-semantic-warning-dark border-semantic-warning/30';
      case 'used': return 'bg-brand-secondary/20 text-brand-secondary border-brand-secondary/30';
      case 'cancelled': return 'bg-semantic-error/20 text-danger border-semantic-error/30';
      case 'refunded': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'past': return 'bg-surface text-text-secondary border-border-default/30';
      default: return 'bg-surface text-text-secondary border-border-default/30';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'upcoming': return 'Activo';
      case 'pending': return 'Pago Pendiente';
      case 'used': return 'Utilizado';
      case 'cancelled': return 'Cancelado';
      case 'refunded': return 'Reembolsado';
      case 'past': return 'Finalizado';
      default: return 'Desconocido';
    }
  };

  const filteredTickets = allTickets.filter(t => {
    if (walletFilter === 'all') return true;
    return t._status === walletFilter;
  });

  return (
    <MobileShell>
      {loading ? (
        <div className="p-8 text-center">
          <Loader2 size={28} className="animate-spin text-brand-primary mx-auto mb-2" />
          <div className="flex flex-col gap-4 mt-4"><Skeleton className="h-32 w-full rounded-12" /><Skeleton className="h-32 w-full rounded-12" /></div>
        </div>
      ) : fetchError ? (
        // BLOCKER FIX: surface network errors instead of silently showing empty state
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-4">
          <div className="w-14 h-14 rounded-full bg-semantic-error/10 flex items-center justify-center">
            <X size={28} className="text-danger" />
          </div>
          <div>
            <h2 className="font-black text-lg mb-1">No pudimos cargar tus entradas</h2>
            <p className="text-text-secondary text-sm">Verifica tu conexión y vuelve a intentar.</p>
          </div>
          <button
            onClick={() => { setLoading(true); setFetchError(false); setRetryCount(c => c + 1); }}
            className="bg-brand-primary text-[#0a0a0a] px-6 py-2.5 rounded-xl font-black text-sm"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="flex flex-col pb-8 px-4 w-full max-w-md mx-auto">
          <div className="flex justify-between items-center mb-4">
            <h1 className="text-2xl font-black">Mis Entradas</h1>
            {copied && (
              <span className="text-xs font-bold text-brand-primary animate-in fade-in duration-200">¡Copiado!</span>
            )}
          </div>

          {/* Filter tabs */}
          <div className="flex gap-2 overflow-x-auto pb-3 mb-4 scrollbar-none -mx-1 px-1">
            {[
              { key: 'all', label: 'Todas' },
              { key: 'upcoming', label: 'Próximas' },
              { key: 'pending', label: 'Pendientes' },
              { key: 'used', label: 'Usadas' },
              { key: 'past', label: 'Pasadas' },
              { key: 'cancelled', label: 'Canceladas' },
              { key: 'refunded', label: 'Reembolsadas' },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => setWalletFilter(f.key)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  walletFilter === f.key
                    ? 'bg-brand-primary text-[#0a0a0a]'
                    : 'bg-surface-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                {f.label}
                {f.key !== 'all' && allTickets.filter(t => t._status === f.key).length > 0 && (
                  <span className="ml-1 opacity-70">({allTickets.filter(t => t._status === f.key).length})</span>
                )}
              </button>
            ))}
          </div>

          {filteredTickets.length === 0 ? (
            <EmptyState 
              icon={QrCode}
              title={walletFilter === 'all' ? 'Sin Entradas' : 'Sin resultados'}
              message={walletFilter === 'all'
                ? 'Registrate en un evento para ver tus entradas acá.'
                : `No tienes entradas con estado "${walletFilter}". Proba otro filtro.`
              }
            />
          ) : (
            <div className="flex flex-col gap-5">
              {filteredTickets.map((ticket) => {
                const isValid = ticket._status === 'upcoming';
                const isPast = ticket._status === 'past';
                const isCancelled = ticket._status === 'cancelled';
                
                return (
                  <div key={ticket.id} className={`bg-background border border-border-default/40 rounded-3xl p-5 shadow-lg flex flex-col relative overflow-hidden transition-all ${
                    isCancelled ? 'opacity-60 grayscale' : isPast ? 'opacity-80' : ''
                  }`}>
                    {isValid && <div className="absolute top-0 left-0 w-1.5 h-full bg-brand-primary"></div>}
                    
                    <div className="flex justify-between items-start mb-4">
                      <h2 className="text-xl font-bold line-clamp-2 leading-tight pr-2 text-text-primary">{ticket.Event?.name || 'Evento'}</h2>
                      {ticket.pending_transfer_id ? (
                        <div className="shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border border-amber-500/30 text-amber-500 bg-amber-500/10">
                          Transf. Pendiente
                        </div>
                      ) : (
                        <div className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${getStatusColor(ticket._status)}`}>
                          {getStatusText(ticket._status)}
                        </div>
                      )}
                    </div>

                    <div className="hidden">
                      {ticket.qr_payload && <QRCodeCanvas id={`qr-canvas-${ticket.id}`} value={ticket.qr_payload} size={512} level="H" />}
                    </div>
                    
                    <div className="space-y-3 mb-6 bg-surface-overlay/50 p-4 rounded-2xl border border-border-default/20">
                      <div className="flex items-center gap-3 text-text-secondary">
                        <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center shrink-0">
                          <Calendar size={16} className="text-brand-primary" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Fecha y Hora</span>
                          <span className="text-sm font-medium text-text-primary">{formatDate(ticket.Event?.start_date)} • {formatTime(ticket.Event?.start_date)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-text-secondary">
                        <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center shrink-0">
                          <MapPin size={16} className="text-brand-primary" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Ubicación</span>
                          <span className="text-sm font-medium text-text-primary line-clamp-1">{formatLocation(ticket.Event?.location)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 mt-auto">
                      {isValid && (
                        <button
                          onClick={() => handleOpenQr(ticket)}
                          disabled={openingId === ticket.id}
                          className="w-full flex items-center justify-center gap-2 bg-brand-primary text-[#0a0a0a] py-3.5 rounded-xl font-black text-sm hover:bg-brand-secondary transition-colors disabled:opacity-60"
                        >
                          {openingId === ticket.id
                            ? <><Loader2 size={18} className="animate-spin" /> Cargando…</>
                            : <><QrCode size={18} /> Ver QR de Ingreso</>}
                        </button>
                      )}
                      
                      <div className="grid grid-cols-4 gap-2">
                        <button 
                          onClick={() => handleShare(ticket)}
                          aria-label="Compartir entrada"
                          className="flex flex-col items-center justify-center gap-1.5 bg-surface-elevated hover:bg-border-default/40 py-3 rounded-xl transition-colors border border-border-default/30"
                        >
                          <Share2 size={18} className="text-brand-primary" />
                          {/* BLOCKER FIX: 9px → 11px min readable size */}
                          <span className="text-[11px] font-bold text-text-secondary uppercase">Compartir</span>
                        </button>
                        
                        <button 
                          onClick={() => handleOpenQr(ticket)}
                          aria-label="Descargar entrada como imagen"
                          className="flex flex-col items-center justify-center gap-1.5 bg-surface-elevated hover:bg-border-default/40 py-3 rounded-xl transition-colors border border-border-default/30"
                        >
                          <Download size={18} className="text-brand-primary" />
                          <span className="text-[11px] font-bold text-text-secondary uppercase">Descargar</span>
                        </button>
                        
                        <button 
                          onClick={() => handleDirections(ticket)}
                          aria-label="Cómo llegar al evento"
                          className="flex flex-col items-center justify-center gap-1.5 bg-surface-elevated hover:bg-border-default/40 py-3 rounded-xl transition-colors border border-border-default/30"
                        >
                          <Map size={18} className="text-brand-primary" />
                          <span className="text-[11px] font-bold text-text-secondary uppercase">Llegar</span>
                        </button>

                        <button 
                          onClick={() => handleCalendar(ticket)}
                          aria-label="Agregar al calendario"
                          className="flex flex-col items-center justify-center gap-1.5 bg-surface-elevated hover:bg-border-default/40 py-3 rounded-xl transition-colors border border-border-default/30"
                        >
                          <CalendarPlus size={18} className="text-brand-primary" />
                          <span className="text-[11px] font-bold text-text-secondary uppercase">Calendario</span>
                        </button>
                      </div>

                      {isValid && (
                        <button
                          onClick={() => { setTransferTicket(ticket); setTransferSuccess(false); setTransferEmail(''); }}
                          disabled={!!ticket.pending_transfer_id}
                          className={`w-full flex items-center justify-center gap-2 border py-2.5 rounded-xl text-xs font-bold transition-colors ${
                            ticket.pending_transfer_id 
                            ? 'bg-surface-elevated/50 border-border-default/20 text-text-muted cursor-not-allowed' 
                            : 'bg-surface-elevated hover:bg-surface-sunken border-border-default/40 text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <ArrowRightLeft size={14} />
                          {ticket.pending_transfer_id ? 'Transferencia en curso' : 'Transferir Entrada'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
            <div className="absolute top-[55%] left-4 right-4 h-0 border-t-2 border-dashed border-border transform -translate-y-1/2 opacity-30"></div>

            <div className="mb-6 text-center pt-2">
              <h2 id="modal-title" className="text-xl font-black leading-tight line-clamp-2">{selectedTicket.Event?.name || 'Evento'}</h2>
              <p className="text-text-secondary text-xs font-medium mt-1">Presenta este QR al ingresar</p>
            </div>
            
            <div className="flex justify-center mb-8 relative z-10">
              <div className="p-4 bg-white rounded-2xl shadow-sm border border-border-default/50" aria-label={`Código QR para entrada ${selectedTicket.id.slice(0, 13)}`}>
                {selectedTicket.qr_payload ? <QRCodeSVG value={selectedTicket.qr_payload} size={220} level="H" includeMargin /> : <p role="status" className="max-w-[220px] text-center text-sm text-text-secondary">QR no disponible para esta entrada.</p>}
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
                disabled={isDownloading || !selectedTicket.qr_payload}
                className="w-full mt-4 py-3 bg-sidebar hover:bg-black text-white rounded-xl font-bold text-sm transition-colors flex justify-center items-center gap-2 focus-visible:ring-2 focus-visible:ring-brand-primary outline-none"
                aria-label="Descargar imagen de la entrada"
              >
                <Download size={18} /> {isDownloading ? 'Generando PNG...' : 'Descargar Pase (PNG)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {transferTicket && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog" aria-modal="true" aria-labelledby="transfer-modal-title"
          onClick={(e) => { if (e.target === e.currentTarget) closeTransferModal(); }}
        >
          <div className="w-full max-w-sm bg-background rounded-3xl p-6 shadow-2xl border border-border-default/30">
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-2">
                <ArrowRightLeft size={20} className="text-brand-primary" />
                <h2 id="transfer-modal-title" className="text-lg font-black">Transferir Entrada</h2>
              </div>
              <button onClick={closeTransferModal} className="p-2 rounded-full hover:bg-surface-elevated transition-colors" aria-label="Cerrar">
                <X size={20} />
              </button>
            </div>

            {transferSuccess ? (
              <div className="text-center py-6">
                <div className="w-16 h-16 rounded-full bg-semantic-success/20 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 size={32} className="text-success" />
                </div>
                <h3 className="font-black text-lg mb-2">¡Enlace enviado!</h3>
                <p className="text-text-secondary text-sm mb-6">Le enviamos un correo a <strong>{transferEmail}</strong> con el enlace para aceptar la entrada. Tiene 48 horas para hacerlo.</p>
                <button onClick={closeTransferModal} className="w-full bg-brand-primary text-[#0a0a0a] py-3 rounded-xl font-black text-sm">
                  Listo
                </button>
              </div>
            ) : (
              <form onSubmit={handleTransfer}>
                <div className="bg-surface-overlay/50 rounded-2xl p-4 mb-5 border border-border-default/20">
                  <p className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Entrada</p>
                  <p className="font-bold text-text-primary truncate">{transferTicket.Event?.name}</p>
                  <p className="text-xs text-text-secondary mt-1">{formatDate(transferTicket.Event?.start_date)}</p>
                </div>

                <div className="mb-5">
                  <label htmlFor="transfer-email" className="block text-sm font-bold mb-2">Email del destinatario</label>
                  <input
                    id="transfer-email"
                    type="email"
                    required
                    value={transferEmail}
                    onChange={(e) => setTransferEmail(e.target.value)}
                    placeholder="nombre@ejemplo.com"
                    className="w-full bg-surface border border-border-default/40 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  />
                </div>

                <div className="bg-semantic-warning/10 border border-semantic-warning/30 rounded-xl p-3 mb-5">
                  <p className="text-xs text-semantic-warning-dark font-medium">
                    ⚠️ Al transferir, <strong>perderás el acceso a esta entrada</strong> de forma permanente. Esta acción no se puede deshacer.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={transferLoading || !transferEmail}
                  className="w-full flex items-center justify-center gap-2 bg-brand-primary text-[#0a0a0a] py-3.5 rounded-xl font-black text-sm hover:bg-brand-secondary disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {transferLoading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  {transferLoading ? 'Enviando enlace...' : 'Enviar enlace de transferencia'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </MobileShell>
  );
}




