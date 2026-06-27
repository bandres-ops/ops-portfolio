import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, Clock3, Keyboard, Loader2, QrCode, ScanLine, TriangleAlert, XCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { MobileShell } from '../components/MobileShell';
import { useToast } from '../context/ToastContext';

const RESULT_META = {
  valid: { label: 'Valido', icon: CheckCircle2, className: 'success' },
  already_used: { label: 'Ya utilizado', icon: Clock3, className: 'warning' },
  invalid: { label: 'Invalido', icon: XCircle, className: 'danger' },
  unpaid: { label: 'Pendiente de pago', icon: TriangleAlert, className: 'warning' },
};

const normalizeScannerCode = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  return lower.startsWith('identifikte:') ? lower.slice('identifikte:'.length).trim() : lower;
};

const shortCode = (value) => {
  const code = String(value || '').trim();
  if (code.length <= 12) return code || '---';
  return `${code.slice(0, 5)}...${code.slice(-5)}`;
};

export default function ScannerPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const videoRef = useRef(null);
  const inputRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const intervalRef = useRef(null);
  const lockRef = useRef(false);
  const lastCodeRef = useRef('');
  const cooldownRef = useRef(0);

  const [cameraState, setCameraState] = useState('idle');
  const [manualCode, setManualCode] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [barcodeSupport] = useState(() => typeof window !== 'undefined' && 'BarcodeDetector' in window);

  const stopCamera = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraState('idle');
  };

  const submitCode = async (rawCode, source = 'manual') => {
    const normalizedCode = normalizeScannerCode(rawCode);
    if (!normalizedCode) {
      setError('Ingresar un codigo QR valido.');
      return;
    }

    if (lastCodeRef.current === normalizedCode && Date.now() < cooldownRef.current) {
      return;
    }

    lastCodeRef.current = normalizedCode;
    cooldownRef.current = Date.now() + 1800;
    setProcessing(true);
    setError('');

    try {
      const { data } = await api.post(`/api/events/${eventId}/scanner/scan`, { code: normalizedCode });
      const nextResult = { ...(data?.data || {}), code: normalizedCode, source };
      setResult(nextResult);

      if (nextResult.status === 'valid') {
        navigator.vibrate?.([45, 30, 80]);
        toast.success(nextResult.message || 'Ingreso validado.');
      } else {
        toast.error(nextResult.message || 'Revisar el resultado.');
      }
    } catch (err) {
      const message = err.response?.data?.error?.message || 'No se pudo consultar el backend.';
      setError(message);
      setResult({ status: 'invalid', message, code: normalizedCode, source });
      toast.error(message);
    } finally {
      setProcessing(false);
      setManualCode('');
      inputRef.current?.focus();
    }
  };

  const startCamera = async () => {
    setError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setError('Este navegador no permite usar la camara.');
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

      setCameraState('active');
      if (!barcodeSupport) {
        setError('La camara esta lista, pero este navegador no detecta QR automaticamente. Usa el ingreso manual.');
      }
    } catch (err) {
      setCameraState('error');
      setError(err?.name === 'NotAllowedError' ? 'Permiso de camara denegado.' : 'No se pudo activar la camara.');
    }
  };

  useEffect(() => {
    startCamera();
    inputRef.current?.focus();

    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (cameraState !== 'active' || !barcodeSupport || !detectorRef.current) {
      return undefined;
    }

    intervalRef.current = window.setInterval(async () => {
      if (lockRef.current || processing) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      lockRef.current = true;

      try {
        const barcodes = await detectorRef.current.detect(video);
        const rawValue = barcodes?.[0]?.rawValue;
        if (rawValue) {
          await submitCode(rawValue, 'camera');
        }
      } catch {
        // ignore scanning hiccups
      } finally {
        lockRef.current = false;
      }
    }, 650);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [cameraState, barcodeSupport, processing]);

  const meta = result ? RESULT_META[result.status] : null;
  const ResultIcon = meta?.icon || QrCode;

  return (
    <MobileShell eventId={eventId}>
      <section className="scanner-card-mobile" style={{ padding: '0', overflow: 'hidden', border: 'none', borderRadius: '32px' }}>
        <div className="scanner-frame-mobile" style={{ minHeight: '50vh', border: 'none', borderRadius: '0' }}>
          {cameraState === 'active' ? (
            <video ref={videoRef} className="scanner-video-mobile" style={{ minHeight: '50vh' }} playsInline muted autoPlay />
          ) : (
            <div className="scanner-placeholder-mobile" style={{ minHeight: '50vh' }}>
              <Camera size={48} />
              <strong style={{ fontSize: '1.2rem' }}>{cameraState === 'error' ? 'Cámara no disponible' : 'Esperando cámara'}</strong>
              <button className="primary-btn" onClick={startCamera} style={{ marginTop: '16px' }}>Activar Cámara</button>
            </div>
          )}
          <div className="scan-target">
            <div className="scan-line" style={{ height: '4px' }} />
          </div>
          {cameraState === 'active' && (
            <button
              className="icon-button"
              onClick={stopCamera}
              style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 10, background: 'rgba(0,0,0,0.5)' }}
            >
              <CameraOff size={24} color="white" />
            </button>
          )}
        </div>
      </section>

      {error && <div className="inline-banner error" style={{ fontSize: '16px', padding: '16px' }}>{error}</div>}

      <section className={`result-card-mobile ${meta?.className || ''}`} style={{ marginTop: '16px', borderRadius: '32px', padding: '24px' }}>
        <div className="section-head" style={{ marginBottom: '20px' }}>
          <div>
            <span className="section-kicker" style={{ fontSize: '14px' }}>Resultado</span>
            <h2 style={{ fontSize: '1.8rem' }}>{meta?.label || 'Listo para escanear'}</h2>
          </div>
          <ResultIcon size={32} />
        </div>

        {result ? (
          <div className="result-body-mobile">
            <div className="result-code" style={{ fontSize: '16px', padding: '8px 16px' }}>{shortCode(result.code)}</div>
            <p style={{ fontSize: '16px', fontWeight: '500' }}>{result.message}</p>
            {result.registration ? (
              <div className="result-meta-grid">
                <div>
                  <span>Nombre</span>
                  <strong style={{ fontSize: '18px' }}>{result.registration.full_name}</strong>
                </div>
                <div>
                  <span>Entrada</span>
                  <strong style={{ fontSize: '18px' }}>{result.registration.ticket_type || 'Entrada'}</strong>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-card-mobile" style={{ fontSize: '16px' }}>Apunta el código QR al centro de la cámara para validarlo instantáneamente.</div>
        )}
      </section>

      <section className="manual-card-mobile" style={{ marginTop: '16px', borderRadius: '32px', padding: '24px' }}>
        <form
          className="manual-form-mobile"
          onSubmit={(e) => {
            e.preventDefault();
            submitCode(manualCode, 'manual');
          }}
          style={{ display: 'flex', gap: '12px' }}
        >
          <input
            ref={inputRef}
            className="mobile-input"
            style={{ fontSize: '18px', padding: '0 20px', flex: 1 }}
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            placeholder="Ingreso manual..."
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
          />
          <button className="primary-btn" type="submit" disabled={processing || !manualCode.trim()} style={{ minWidth: '80px' }}>
            {processing ? <Loader2 size={24} className="spin" /> : <Keyboard size={24} />}
          </button>
        </form>
      </section>
    </MobileShell>
  );
}
