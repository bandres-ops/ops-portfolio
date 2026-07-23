import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock3,
  Keyboard,
  Loader2,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  TriangleAlert,
  XCircle,
  History,
  Download,
  MapPin,
  MapPinOff,
} from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

const RESULT_META = {
  valid: {
    label: 'Valido',
    shortLabel: 'Validado',
    icon: CheckCircle2,
    tone: 'success',
  },
  already_used: {
    label: 'Ya utilizado',
    shortLabel: 'Ya usado',
    icon: Clock3,
    tone: 'warning',
  },
  invalid: {
    label: 'Invalido',
    shortLabel: 'No reconocido',
    icon: XCircle,
    tone: 'danger',
  },
  unpaid: {
    label: 'No pagado',
    shortLabel: 'Pendiente de pago',
    icon: ShieldAlert,
    tone: 'warning',
  },
};

const normalizeScannerCode = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  if (trimmed.toLowerCase().startsWith('identifikte:')) {
    return trimmed.slice('identifikte:'.length).trim();
  }
  return trimmed;
};

const shortCode = (value) => {
  const code = String(value || '').trim();
  if (!code) return '---';
  if (code.length <= 12) return code;
  return `${code.slice(0, 5)}...${code.slice(-5)}`;
};

const formatDateTime = (value) => {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function StaffScannerPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const videoRef = useRef(null);
  const manualInputRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectLockRef = useRef(false);
  const processingRef = useRef(false);
  const cooldownRef = useRef(0);
  const lastCodeRef = useRef('');

  const [cameraStatus, setCameraStatus] = useState('idle');
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [lastResult, setLastResult] = useState(null);
  const [recentValid, setRecentValid] = useState([]);
  const [barcodeSupport] = useState(() => typeof window !== 'undefined' && 'BarcodeDetector' in window);
  const [exporting, setExporting] = useState(false);

  // GPS Tracking state
  const [gpsStatus, setGpsStatus] = useState('idle'); // idle, active, denied, error
  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const lastPosRef = useRef({ lat: null, lng: null });

  const stopCamera = () => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraStatus('idle');
  };

  const submitCode = async (rawCode, source = 'manual') => {
    const normalizedCode = normalizeScannerCode(rawCode);
    if (!normalizedCode) {
      setCameraError('Ingresar un codigo QR valido.');
      return;
    }

    if (processingRef.current) return;
    if (lastCodeRef.current === normalizedCode && Date.now() < cooldownRef.current) return;

    lastCodeRef.current = normalizedCode;
    cooldownRef.current = Date.now() + 1500;

    processingRef.current = true;
    setProcessing(true);
    setCameraError('');

    try {
      const { data } = await api.post(`/api/events/${eventId}/scanner/scan`, {
        code: normalizedCode,
      });

      const result = data?.data || {};
      const status = result.status || 'invalid';
      const nextResult = {
        ...result,
        status,
        code: result.code || normalizedCode,
        source,
        scannedAt: new Date().toISOString(),
      };

      setLastResult(nextResult);
      setScanCount((value) => value + 1);

      if (status === 'valid') {
        setRecentValid((value) => [
          {
            id: result.registration?.id || normalizedCode,
            name: result.registration?.full_name || 'Sin nombre',
            ticketType: result.registration?.ticket_type || 'Entrada',
            code: normalizedCode,
            checkedInAt: result.checkedInAt || new Date().toISOString(),
          },
          ...value,
        ].slice(0, 5));

        if (navigator.vibrate) {
          navigator.vibrate([60, 35, 90]);
        }

        toast.success(result.message || 'Ingreso validado');
      } else if (status === 'already_used') {
        toast.error(result.message || 'El QR ya fue utilizado');
      } else if (status === 'unpaid') {
        toast.error(result.message || 'La inscripcion aun no esta paga');
      } else {
        toast.error(result.message || 'QR invalido');
      }
    } catch (err) {
      const message = err.response?.data?.error?.message || 'No se pudo consultar el backend.';
      setCameraError(message);
      toast.error(message);
      setLastResult({
        status: 'invalid',
        message,
        code: normalizedCode,
        source,
        scannedAt: new Date().toISOString(),
      });
    } finally {
      processingRef.current = false;
      setProcessing(false);
      setManualCode('');
      if (manualInputRef.current) {
        manualInputRef.current.focus();
      }
    }
  };

  const handleSearch = async (query) => {
    setManualCode(query);
    if (!query || query.length < 3) {
      setSearchResults([]);
      return;
    }
    
    setIsSearching(true);
    try {
      // Usamos el endpoint de registros para buscar por DNI o Nombre
      const { data } = await api.get(`/api/events/${eventId}/registrations`, {
        params: { search: query, limit: 5 }
      });
      setSearchResults(data?.data?.registrations || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleExportCheckins = async (format) => {
    setExporting(true);
    try {
      const response = await api.get(`/api/events/${eventId}/exports/checkins`, {
        params: {
          page: 1,
          limit: 100,
          format,
        },
        responseType: 'blob',
      });
      downloadResponseFile(response, `checkins-${eventId}.${format}`);
      toast.success('Exportación de check-ins generada.');
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'No se pudo exportar los check-ins.');
    } finally {
      setExporting(false);
    }
  };

  const startCamera = async () => {
    console.log('[Scanner Audit] startCamera() called. Current cameraStatus:', cameraStatus);
    console.log('[Scanner Audit] videoRef.current exists before getUserMedia?:', !!videoRef.current);
    
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      console.warn('[Scanner Audit] getUserMedia is not supported in this browser.');
      setCameraStatus('error');
      setCameraError('Este navegador no permite acceder a la camara.');
      return;
    }

    try {
      console.log('[Scanner Audit] Requesting camera permission...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment'
        },
        audio: false,
      });

      console.log('[Scanner Audit] Camera permission granted. Stream obtained:', stream.id);
      const videoTrack = stream.getVideoTracks()[0];
      console.log('[Scanner Audit] Video track:', videoTrack ? `${videoTrack.label} (readyState: ${videoTrack.readyState})` : 'No video tracks found');

      streamRef.current = stream;
      
      console.log('[Scanner Audit] videoRef.current right after getUserMedia resolves:', !!videoRef.current);
      if (videoRef.current) {
        console.log('[Scanner Audit] Assigning srcObject to videoRef.current...');
        videoRef.current.srcObject = stream;
        
        console.log('[Scanner Audit] Calling video.play()...');
        await videoRef.current.play().then(() => {
           console.log('[Scanner Audit] video.play() resolved successfully!');
        }).catch((err) => {
           console.error('[Scanner Audit] video.play() failed:', err);
        });
      } else {
        console.warn('[Scanner Audit] CRITICAL: videoRef.current is NULL! Cannot assign srcObject.');
      }

      if (barcodeSupport) {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
        console.log('[Scanner Audit] BarcodeDetector initialized.');
      }

      console.log('[Scanner Audit] Setting cameraStatus to "active" -> Triggering React re-render');
      setCameraStatus('active');

      if (!barcodeSupport) {
        setCameraError('La camara esta activa, pero este navegador no detecta QR de forma nativa. Usar ingreso manual.');
      }
    } catch (err) {
      console.error('[Scanner Audit] getUserMedia failed:', err);
      setCameraStatus('error');
      setCameraError(err?.name === 'NotAllowedError'
        ? 'Permiso de camara denegado.'
        : 'No se pudo activar la camara.');
    }
  };

  const startGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      toast.error('Geolocalización no soportada en este navegador.');
      return;
    }

    if (!socketRef.current) {
      socketRef.current = createEventSocket(eventId);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setGpsStatus('active');
        const { latitude, longitude, accuracy } = position.coords;
        const last = lastPosRef.current;
        if (last.lat !== latitude || last.lng !== longitude) {
          lastPosRef.current = { lat: latitude, lng: longitude };
          if (socketRef.current?.connected) {
            socketRef.current.emit('staff:update-location', { latitude, longitude, accuracy });
          }
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGpsStatus('denied');
          toast.error('Permiso de GPS denegado.');
        } else {
          setGpsStatus('error');
          toast.error('Error obteniendo ubicación GPS.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
  };

  const stopGps = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setGpsStatus('idle');
  };

  useEffect(() => {
    if (cameraStatus !== 'active' || !barcodeSupport || !detectorRef.current) {
      return undefined;
    }

    scanTimerRef.current = window.setInterval(async () => {
      if (detectLockRef.current || processingRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      detectLockRef.current = true;

      try {
        const barcodes = await detectorRef.current.detect(video);
        const rawValue = barcodes?.[0]?.rawValue;
        if (rawValue) {
          await submitCode(rawValue, 'camera');
        }
      } catch (err) {
        console.error(err);
      } finally {
        detectLockRef.current = false;
      }
    }, 650);

    return () => {
      if (scanTimerRef.current) {
        window.clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
  }, [barcodeSupport, cameraStatus, eventId]);

  useEffect(() => {
    console.log('[Scanner Audit] Component mounted. Initializing startCamera()...');
    startCamera();
    if (manualInputRef.current) {
      manualInputRef.current.focus();
    }

    return () => {
      console.log('[Scanner Audit] Component unmounting. Cleaning up...');
      stopCamera();
      stopGps();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Monitor cameraStatus changes
  useEffect(() => {
    console.log('[Scanner Audit] cameraStatus changed to:', cameraStatus);
    if (cameraStatus === 'active') {
      console.log('[Scanner Audit] After cameraStatus=active render, videoRef is:', !!videoRef.current);
      if (videoRef.current) {
         console.log('[Scanner Audit] videoRef.srcObject after active render:', !!videoRef.current.srcObject);
      }
    }
  }, [cameraStatus]);

  const resultMeta = lastResult ? RESULT_META[lastResult.status] : null;
  const ResultIcon = resultMeta?.icon || ScanLine;

  const getResultToneClass = (tone) => {
    switch(tone) {
      case 'success': return 'border-semantic-success/30 bg-semantic-success/5 shadow-sm';
      case 'warning': return 'border-semantic-warning/30 bg-semantic-warning/5 shadow-sm';
      case 'danger': return 'border-semantic-error/30 bg-semantic-error/5 shadow-sm';
      default: return 'bg-surface-elevated';
    }
  };

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} className="hidden md:flex" />

      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col gap-6 mb-8">
          <div className="flex flex-col gap-5 max-w-2xl mx-auto w-full">
            <div>
              <div className="inline-flex items-center gap-2 mb-3 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-brand-primary bg-surface-white border border-brand-primary/20 rounded-full shadow-sm">
                <QrCode size={14} />
                Staff Scanner
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-text-primary">Control de acceso</h1>
              <p className="text-text-secondary mt-1">
                Escanea el QR con la cámara o ingresa el código manualmente para validar el ingreso.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${cameraStatus === 'active' ? 'bg-semantic-success/10 text-semantic-success border-semantic-success/20' : cameraStatus === 'error' ? 'bg-semantic-error/10 text-semantic-error border-semantic-error/20' : 'bg-surface-white text-text-secondary border-border-default'}`}>
                {cameraStatus === 'active' ? <Camera size={13} /> : cameraStatus === 'error' ? <CameraOff size={13} /> : <RotateCcw size={13} />}
                {cameraStatus === 'active' ? 'Cámara activa' : cameraStatus === 'error' ? 'Sin cámara' : 'Listo para iniciar'}
              </span>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${barcodeSupport ? 'bg-brand-primary/10 text-brand-primary border-brand-primary/20' : 'bg-semantic-warning/10 text-semantic-warning border-semantic-warning/20'}`}>
                {barcodeSupport ? <ScanLine size={13} /> : <TriangleAlert size={13} />}
                {barcodeSupport ? 'QR automático' : 'Manual requerido'}
              </span>
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${gpsStatus === 'active' ? 'bg-semantic-success/10 text-semantic-success border-semantic-success/20 hover:bg-semantic-success/20' : gpsStatus === 'error' || gpsStatus === 'denied' ? 'bg-semantic-error/10 text-semantic-error border-semantic-error/20 hover:bg-semantic-error/20' : 'bg-surface-white text-text-secondary border-border-default hover:bg-surface-overlay hover:text-brand-primary hover:border-brand-primary/30'}`}
                onClick={gpsStatus === 'active' ? stopGps : startGps}
              >
                {gpsStatus === 'active' ? <MapPin size={13} /> : <MapPinOff size={13} />}
                {gpsStatus === 'active' ? 'GPS Activo' : gpsStatus === 'denied' ? 'GPS Denegado' : gpsStatus === 'error' ? 'GPS Error' : 'Activar GPS'}
              </button>
            </div>
              
              <div className="flex flex-wrap items-center gap-2">
                <Button 
                  variant="secondary" 
                  size="compact" 
                  onClick={() => handleExportCheckins('csv')} 
                  disabled={exporting}
                  leftIcon={<Download size={13} />}
                >
                  CSV
                </Button>
                <Button 
                  variant="secondary" 
                  size="compact" 
                  onClick={() => handleExportCheckins('xlsx')} 
                  disabled={exporting}
                  leftIcon={<Download size={13} />}
                >
                  XLSX
                </Button>
              </div>
            </div>
          </div>

          {cameraError && (
            <div className="flex items-start gap-3 p-4 bg-semantic-error/10 border border-semantic-error/30 text-semantic-error rounded-xl font-medium text-sm">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}
        </div>

        <div className="max-w-2xl mx-auto flex flex-col gap-6 items-stretch">
          <div className="flex flex-col gap-6">
            <Card className="flex flex-col bg-surface-elevated">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5 p-5 pb-0">
                <div>
                  <h2 className="text-lg font-bold text-text-primary tracking-tight">Cámara mobile</h2>
                  <p className="text-sm text-text-secondary mt-1">Apunta el QR dentro del marco. El sistema consultará en tiempo real.</p>
                </div>
                <Button 
                  variant="secondary" 
                  size="compact" 
                  onClick={cameraStatus === 'active' ? stopCamera : startCamera}
                  className="shrink-0 w-full sm:w-auto justify-center"
                  leftIcon={cameraStatus === 'active' ? <CameraOff size={16} /> : <Camera size={16} />}
                >
                  {cameraStatus === 'active' ? 'Pausar' : 'Activar'}
                </Button>
              </div>

              <div className="p-5 pt-0">
                <div className="relative min-h-[340px] sm:min-h-[420px] rounded-2xl overflow-hidden bg-brand-primary mb-4 border border-border-default shadow-inner">
                  {cameraStatus === 'active' ? (
                    <video
                      ref={(el) => {
                         if (el && !videoRef.current) console.log('[Scanner Audit] <video> DOM element mounted!');
                         videoRef.current = el;
                      }}
                      className="w-full h-full min-h-[340px] sm:min-h-[420px] object-cover scale-x-[-1]"
                      playsInline
                      muted
                      autoPlay
                      onLoadedMetadata={(e) => console.log('[Scanner Audit] Video Event: loadedmetadata. Resolution:', e.target.videoWidth, 'x', e.target.videoHeight)}
                      onCanPlay={() => console.log('[Scanner Audit] Video Event: canplay')}
                      onPlay={() => console.log('[Scanner Audit] Video Event: play')}
                      onError={(e) => console.error('[Scanner Audit] Video Event: error', e.target.error)}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-text-inverse">
                      <div className="w-20 h-20 rounded-2xl flex items-center justify-center bg-white/10 border border-white/10 text-brand-subtle shadow-inner">
                        <Camera size={32} />
                      </div>
                      <strong className="text-lg font-bold">{cameraStatus === 'error' ? 'Cámara no disponible' : 'Esperando activación de cámara'}</strong>
                      <span className="text-sm text-text-inverse opacity-70 max-w-[32ch]">
                        {cameraStatus === 'error'
                          ? 'Revisar permisos o usar ingreso manual.'
                          : 'Activar la cámara para comenzar el escaneo.'}
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(180deg,rgba(15,23,42,0.08)_0%,transparent_18%,transparent_82%,rgba(15,23,42,0.08)_100%)]" />
                  
                  {cameraStatus === 'active' && (
                    <div className="absolute left-[12%] right-[12%] top-[22%] h-[2px] rounded-full bg-gradient-to-r from-transparent via-semantic-success to-transparent shadow-[0_0_18px_rgba(34,197,94,0.75)] animate-pulse" style={{ animationDuration: '2s' }} />
                  )}
                  
                  <div className="absolute top-[18px] left-[18px] w-7 h-7 border-t-4 border-l-4 border-white/90 rounded-tl-xl" />
                  <div className="absolute top-[18px] right-[18px] w-7 h-7 border-t-4 border-r-4 border-white/90 rounded-tr-xl" />
                  <div className="absolute bottom-[18px] left-[18px] w-7 h-7 border-b-4 border-l-4 border-white/90 rounded-bl-xl" />
                  <div className="absolute bottom-[18px] right-[18px] w-7 h-7 border-b-4 border-r-4 border-white/90 rounded-br-xl" />
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full border border-border-light bg-surface-white text-text-secondary text-xs font-bold shadow-sm">Compatible con QR impreso o en pantalla</span>
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full border border-border-light bg-surface-white text-text-secondary text-xs font-bold shadow-sm">Se recomienda modo de una sola mano</span>
                </div>
              </div>
            </Card>

            <Card className="bg-surface-elevated p-5">
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-text-primary tracking-tight">Ingreso manual</h2>
                  <p className="text-sm text-text-secondary mt-1">Busca por DNI, Nombre o Código QR.</p>
                </div>
                <Keyboard size={20} className="text-brand-primary shrink-0" />
              </div>

              <div className="relative flex flex-col gap-4">
                <Input
                  ref={manualInputRef}
                  type="text"
                  inputMode="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  placeholder="Ej: 35123456 o Juan Pérez"
                  value={manualCode}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="font-sans text-base"
                />

                {manualCode.length >= 3 && (
                  <div className="absolute top-[48px] left-0 right-0 z-50 max-h-60 overflow-y-auto bg-surface-elevated border border-border-default rounded-xl shadow-xl flex flex-col p-2 gap-1">
                    {isSearching ? (
                      <div className="p-3 text-center text-sm text-text-secondary flex justify-center items-center gap-2">
                        <Loader2 size={14} className="animate-spin" /> Buscando...
                      </div>
                    ) : searchResults.length > 0 ? (
                      searchResults.map((reg) => (
                        <button
                          key={reg.id}
                          type="button"
                          className="flex flex-col text-left p-3 hover:bg-surface-base rounded-lg transition-colors border border-transparent hover:border-border-subtle"
                          onClick={() => {
                            setSearchResults([]);
                            setManualCode('');
                            submitCode(reg.qrCodeValue || reg.qr_code, 'manual');
                          }}
                        >
                          <div className="flex justify-between items-center w-full">
                            <strong className="text-sm text-text-primary">{reg.full_name}</strong>
                            {reg.checked_in && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-semantic-warning/10 text-semantic-warning">
                                Ya ingresó
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between items-center mt-1 w-full text-xs text-text-secondary">
                            <span>{reg.email}</span>
                            <span className="font-mono bg-surface-overlay px-1.5 py-0.5 rounded border border-border-default">{shortCode(reg.qrCodeValue || reg.qr_code)}</span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="p-3 text-center text-sm text-text-secondary">
                        No se encontraron resultados
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button 
                    type="button" 
                    className="flex-1 justify-center" 
                    disabled={processing || !manualCode.trim()}
                    onClick={() => {
                      setSearchResults([]);
                      submitCode(manualCode, 'manual');
                    }}
                    leftIcon={processing ? <Loader2 size={18} className="animate-spin" /> : <ScanLine size={18} />}
                  >
                    {processing ? 'Validando' : 'Validar Código'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="sm:w-32 justify-center"
                    onClick={() => {
                      setManualCode('');
                      setSearchResults([]);
                      setLastResult(null);
                      setCameraError('');
                      if (manualInputRef.current) {
                        manualInputRef.current.focus();
                      }
                    }}
                  >
                    Limpiar
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <aside className="flex flex-col gap-6">
            <Card className={`p-5 transition-colors duration-slow ${getResultToneClass(resultMeta?.tone)}`}>
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-text-primary tracking-tight">Resultado</h2>
                  <p className="text-sm text-text-secondary mt-1">Confirmación visual del último escaneo.</p>
                </div>
                <ResultIcon size={24} className={resultMeta ? `text-semantic-${resultMeta.tone}` : 'text-text-secondary'} />
              </div>

              {lastResult ? (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-extrabold tracking-wide uppercase text-text-inverse bg-brand-primary`}>
                      {resultMeta?.label || lastResult.status}
                    </span>
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold font-mono bg-surface-sunken text-text-secondary border border-border-default">
                      {shortCode(lastResult.code)}
                    </span>
                  </div>

                  <p className="text-base font-bold text-text-primary">{lastResult.message}</p>

                  {lastResult.registration ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-surface-white border border-border-default shadow-sm">
                        <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1">Nombre</span>
                        <strong className="block text-sm font-black text-text-primary truncate" title={lastResult.registration.full_name}>{lastResult.registration.full_name || 'Sin nombre'}</strong>
                      </div>
                      <div className="p-3.5 rounded-xl bg-surface-white border border-border-default shadow-sm">
                        <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1">Email</span>
                        <strong className="block text-sm font-black text-text-primary truncate" title={lastResult.registration.email}>{lastResult.registration.email || 'Sin email'}</strong>
                      </div>
                      <div className="p-3.5 rounded-xl bg-surface-white border border-border-default shadow-sm">
                        <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1">Entrada</span>
                        <strong className="block text-sm font-black text-text-primary truncate" title={lastResult.registration.ticket_type}>{lastResult.registration.ticket_type || 'Entrada'}</strong>
                      </div>
                      <div className="p-3.5 rounded-xl bg-surface-white border border-border-default shadow-sm">
                        <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1">Check-in</span>
                        <strong className="block text-sm font-black text-text-primary truncate">{formatDateTime(lastResult.checkedInAt || lastResult.registration.checked_in_at)}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-border-default bg-surface-base text-text-secondary text-sm">
                      El backend no encontró una inscripción asociada a ese QR.
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-border-default bg-surface-base text-text-secondary text-sm">
                  Aún no hay un resultado. Al primer escaneo vas a ver el estado acá.
                </div>
              )}
            </Card>

            <Card className="bg-surface-elevated p-5">
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-text-primary tracking-tight">Últimos válidos</h2>
                  <p className="text-sm text-text-secondary mt-1">Ingresos confirmados recientemente.</p>
                </div>
                <History size={20} className="text-brand-primary shrink-0" />
              </div>

              <div className="flex flex-col gap-2.5">
                {recentValid.length > 0 ? (
                  recentValid.map((item) => (
                    <div key={`${item.id}-${item.checkedInAt}`} className="p-3.5 rounded-xl border border-border-light bg-surface-white shadow-sm hover:border-border-default transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <strong className="block text-sm font-bold text-text-primary truncate" title={item.name}>{item.name}</strong>
                          <span className="block text-xs text-text-secondary capitalize mt-0.5 truncate">{item.ticketType}</span>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <span className="font-mono text-xs font-semibold text-text-tertiary bg-surface-overlay px-1.5 py-0.5 rounded border border-border-subtle">{shortCode(item.code)}</span>
                          <span className="text-xs text-text-secondary">{formatDateTime(item.checkedInAt)}</span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center rounded-xl border border-dashed border-border-default bg-surface-base text-text-secondary text-sm">
                    Los ingresos validados van a aparecer aquí.
                  </div>
                )}
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4 bg-surface-white">
                <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1.5">Escaneos procesados</span>
                <strong className="block text-2xl font-black text-text-primary">{scanCount}</strong>
              </Card>
              <Card className="p-4 bg-surface-white">
                <span className="block text-xs font-bold text-text-tertiary uppercase tracking-wider mb-1.5">Estado de operación</span>
                <strong className="block text-sm font-bold text-brand-primary leading-tight mt-1">
                  {processing ? 'Consultando backend...' : 'Listo para escanear'}
                </strong>
              </Card>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
