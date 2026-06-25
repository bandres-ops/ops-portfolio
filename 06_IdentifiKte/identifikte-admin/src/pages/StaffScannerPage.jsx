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

import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import './StaffScannerPage.css';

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

  const lower = trimmed.toLowerCase();
  return lower.startsWith('identifikte:')
    ? lower.slice('identifikte:'.length).trim()
    : lower;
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
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error');
      setCameraError('Este navegador no permite acceder a la camara.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (barcodeSupport) {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      }

      setCameraStatus('active');

      if (!barcodeSupport) {
        setCameraError('La camara esta activa, pero este navegador no detecta QR de forma nativa. Usar ingreso manual.');
      }
    } catch (err) {
      console.error(err);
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
    startCamera();
    if (manualInputRef.current) {
      manualInputRef.current.focus();
    }

    return () => {
      stopCamera();
      stopGps();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resultMeta = lastResult ? RESULT_META[lastResult.status] : null;
  const ResultIcon = resultMeta?.icon || ScanLine;

  return (
    <div className="layout scanner-page">
      <Sidebar eventId={eventId} />

      <main className="main-content scanner-main">
        <div className="scanner-hero">
          <div className="page-header scanner-header">
            <div>
              <div className="scanner-eyebrow">
                <QrCode size={14} />
                Staff Scanner
              </div>
              <h1 className="page-title">Control de acceso</h1>
              <p className="page-subtitle">
                Escanea el QR con la camara o ingresa el codigo manualmente para validar el ingreso.
              </p>
            </div>

            <div className="scanner-badges">
              <span className={`scanner-pill ${cameraStatus === 'active' ? 'live' : cameraStatus === 'error' ? 'error' : 'idle'}`}>
                {cameraStatus === 'active' ? <Camera size={13} /> : cameraStatus === 'error' ? <CameraOff size={13} /> : <RotateCcw size={13} />}
                {cameraStatus === 'active' ? 'Camara activa' : cameraStatus === 'error' ? 'Sin camara' : 'Listo para iniciar'}
              </span>
              <span className={`scanner-pill ${barcodeSupport ? 'support' : 'warning'}`}>
                {barcodeSupport ? <ScanLine size={13} /> : <TriangleAlert size={13} />}
                {barcodeSupport ? 'QR automatico' : 'Manual requerido'}
              </span>
              <button
                type="button"
                className={`scanner-pill ${gpsStatus === 'active' ? 'live' : gpsStatus === 'error' || gpsStatus === 'denied' ? 'error' : 'idle'}`}
                onClick={gpsStatus === 'active' ? stopGps : startGps}
                style={{ cursor: 'pointer', border: 'none', fontFamily: 'inherit' }}
              >
                {gpsStatus === 'active' ? <MapPin size={13} /> : <MapPinOff size={13} />}
                {gpsStatus === 'active' ? 'GPS Activo' : gpsStatus === 'denied' ? 'GPS Denegado' : gpsStatus === 'error' ? 'GPS Error' : 'Activar GPS'}
              </button>
              <div className="scanner-export-actions">
                <button className="btn-secondary" onClick={() => handleExportCheckins('csv')} disabled={exporting}>
                  <Download size={13} />
                  CSV
                </button>
                <button className="btn-secondary" onClick={() => handleExportCheckins('xlsx')} disabled={exporting}>
                  <Download size={13} />
                  XLSX
                </button>
              </div>
            </div>
          </div>

          {cameraError && (
            <div className="scanner-alert">
              <TriangleAlert size={16} />
              <span>{cameraError}</span>
            </div>
          )}

          <section className="scanner-grid">
            <div className="scanner-column">
              <article className="scanner-card scanner-camera-card">
                <div className="scanner-card-head">
                  <div>
                    <h2 className="scanner-section-title">Camara mobile</h2>
                    <p className="scanner-section-subtitle">
                      Apunta el QR dentro del marco. El sistema consultara el backend en tiempo real.
                    </p>
                  </div>

                  <button className="scanner-icon-btn" onClick={cameraStatus === 'active' ? stopCamera : startCamera}>
                    {cameraStatus === 'active' ? <CameraOff size={16} /> : <Camera size={16} />}
                    {cameraStatus === 'active' ? 'Pausar' : 'Activar'}
                  </button>
                </div>

                <div className="scanner-video-shell">
                  <div className="scanner-video-frame">
                    {cameraStatus === 'active' ? (
                      <video
                        ref={videoRef}
                        className="scanner-video"
                        playsInline
                        muted
                        autoPlay
                      />
                    ) : (
                      <div className="scanner-video-placeholder">
                        <div className="scanner-placeholder-icon">
                          <Camera size={28} />
                        </div>
                        <strong>{cameraStatus === 'error' ? 'Camara no disponible' : 'Esperando activacion de camara'}</strong>
                        <span>
                          {cameraStatus === 'error'
                            ? 'Revisar permisos o usar ingreso manual.'
                            : 'Activar la camara para comenzar el escaneo.'}
                        </span>
                      </div>
                    )}

                    <div className="scanner-frame-overlay">
                      <div className="scanner-scanline" />
                    </div>
                    <div className="scanner-corners corner-tl" />
                    <div className="scanner-corners corner-tr" />
                    <div className="scanner-corners corner-bl" />
                    <div className="scanner-corners corner-br" />
                  </div>

                  <div className="scanner-hints">
                    <span>Compatible con QR impreso o en pantalla</span>
                    <span>Se recomienda modo de una sola mano</span>
                  </div>
                </div>
              </article>

              <article className="scanner-card scanner-manual-card">
                <div className="scanner-card-head">
                  <div>
                    <h2 className="scanner-section-title">Ingreso manual</h2>
                    <p className="scanner-section-subtitle">
                      Pega el codigo completo o solo el identificador del QR.
                    </p>
                  </div>
                  <Keyboard size={18} className="scanner-head-icon" />
                </div>

                <form
                  className="scanner-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitCode(manualCode, 'manual');
                  }}
                >
                  <input
                    ref={manualInputRef}
                    className="input-field scanner-input"
                    type="text"
                    inputMode="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    placeholder="identifikte:..."
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                  />

                  <div className="scanner-actions">
                    <button type="submit" className="btn-primary scanner-submit" disabled={processing || !manualCode.trim()}>
                      {processing ? <Loader2 size={16} className="spin" /> : <ScanLine size={16} />}
                      {processing ? 'Validando' : 'Validar'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary scanner-secondary"
                      onClick={() => {
                        setManualCode('');
                        setLastResult(null);
                        setCameraError('');
                        if (manualInputRef.current) {
                          manualInputRef.current.focus();
                        }
                      }}
                    >
                      Limpiar
                    </button>
                  </div>
                </form>
              </article>
            </div>

            <aside className="scanner-column scanner-aside">
              <article className={`scanner-card scanner-result-card ${resultMeta ? `tone-${resultMeta.tone}` : 'tone-idle'}`}>
                <div className="scanner-card-head">
                  <div>
                    <h2 className="scanner-section-title">Resultado</h2>
                    <p className="scanner-section-subtitle">
                      Confirmacion visual del ultimo escaneo recibido.
                    </p>
                  </div>
                  <ResultIcon size={20} />
                </div>

                {lastResult ? (
                  <div className="scanner-result-body">
                    <div className="scanner-result-chip">
                      <span className="scanner-result-chip-label">{resultMeta?.label || lastResult.status}</span>
                      <span className="scanner-result-chip-code">{shortCode(lastResult.code)}</span>
                    </div>

                    <p className="scanner-result-message">{lastResult.message}</p>

                    {lastResult.registration ? (
                      <div className="scanner-result-details">
                        <div>
                          <span>Nombre</span>
                          <strong>{lastResult.registration.full_name || 'Sin nombre'}</strong>
                        </div>
                        <div>
                          <span>Email</span>
                          <strong>{lastResult.registration.email || 'Sin email'}</strong>
                        </div>
                        <div>
                          <span>Entrada</span>
                          <strong>{lastResult.registration.ticket_type || 'Entrada'}</strong>
                        </div>
                        <div>
                          <span>Check-in</span>
                          <strong>{formatDateTime(lastResult.checkedInAt || lastResult.registration.checked_in_at)}</strong>
                        </div>
                      </div>
                    ) : (
                      <div className="scanner-empty-block">
                        El backend no encontro una inscripcion asociada a ese QR.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="scanner-empty-block">
                    Aun no hay un resultado. Al primer escaneo vas a ver el estado aca.
                  </div>
                )}
              </article>

              <article className="scanner-card scanner-recent-card">
                <div className="scanner-card-head">
                  <div>
                    <h2 className="scanner-section-title">Ultimos validos</h2>
                    <p className="scanner-section-subtitle">
                      Solo se guardan los ingresos confirmados para tener una vista rapida.
                    </p>
                  </div>
                  <History size={18} className="scanner-head-icon" />
                </div>

                <div className="scanner-recent-list">
                  {recentValid.length > 0 ? (
                    recentValid.map((item) => (
                      <article key={`${item.id}-${item.checkedInAt}`} className="scanner-recent-item">
                        <div className="scanner-recent-main">
                          <strong>{item.name}</strong>
                          <span>{item.ticketType}</span>
                        </div>
                        <div className="scanner-recent-meta">
                          <span>{shortCode(item.code)}</span>
                          <span>{formatDateTime(item.checkedInAt)}</span>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="scanner-empty-block scanner-empty-small">
                      Los ingresos validados van a aparecer aqui.
                    </div>
                  )}
                </div>
              </article>

              <article className="scanner-card scanner-summary-card">
                <div className="scanner-summary-item">
                  <span>Escaneos procesados</span>
                  <strong>{scanCount}</strong>
                </div>
                <div className="scanner-summary-item">
                  <span>Estado de operacion</span>
                  <strong>{processing ? 'Consultando backend...' : 'Listo para escanear'}</strong>
                </div>
              </article>
            </aside>
          </section>
        </div>
      </main>
    </div>
  );
}
