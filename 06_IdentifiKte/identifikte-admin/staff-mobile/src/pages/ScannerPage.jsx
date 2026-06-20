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
      <section className="scanner-card-mobile">
        <div className="section-head">
          <div>
            <span className="section-kicker">Scanner QR</span>
            <h2>Validacion inmediata</h2>
          </div>
          <button className="icon-button" onClick={cameraState === 'active' ? stopCamera : startCamera}>
            {cameraState === 'active' ? <CameraOff size={16} /> : <Camera size={16} />}
            {cameraState === 'active' ? 'Pausar' : 'Camara'}
          </button>
        </div>

        <div className="scanner-frame-mobile">
          {cameraState === 'active' ? (
            <video ref={videoRef} className="scanner-video-mobile" playsInline muted autoPlay />
          ) : (
            <div className="scanner-placeholder-mobile">
              <Camera size={30} />
              <strong>{cameraState === 'error' ? 'Camara no disponible' : 'Esperando activacion'}</strong>
              <span>La vista esta optimizada para Android y escaneo de una sola mano.</span>
            </div>
          )}
          <div className="scan-target">
            <div className="scan-line" />
          </div>
        </div>

        {error && <div className="inline-banner error">{error}</div>}
      </section>

      <section className={`result-card-mobile ${meta?.className || ''}`}>
        <div className="section-head">
          <div>
            <span className="section-kicker">Resultado</span>
            <h2>{meta?.label || 'Aun sin escaneo'}</h2>
          </div>
          <ResultIcon size={20} />
        </div>

        {result ? (
          <div className="result-body-mobile">
            <div className="result-code">{shortCode(result.code)}</div>
            <p>{result.message}</p>
            {result.registration ? (
              <div className="result-meta-grid">
                <div>
                  <span>Nombre</span>
                  <strong>{result.registration.full_name}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{result.registration.email}</strong>
                </div>
                <div>
                  <span>Entrada</span>
                  <strong>{result.registration.ticket_type || 'Entrada'}</strong>
                </div>
                <div>
                  <span>Estado</span>
                  <strong>{result.registration.payment_status}</strong>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-card-mobile">Escanea o pega un codigo para ver la respuesta en vivo.</div>
        )}
      </section>

      <section className="manual-card-mobile">
        <div className="section-head">
          <div>
            <span className="section-kicker">Ingreso manual</span>
            <h2>Codigo QR</h2>
          </div>
          <Keyboard size={18} />
        </div>

        <form
          className="manual-form-mobile"
          onSubmit={(e) => {
            e.preventDefault();
            submitCode(manualCode, 'manual');
          }}
        >
          <input
            ref={inputRef}
            className="mobile-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            placeholder="identifikte:..."
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
          />
          <button className="primary-btn" type="submit" disabled={processing || !manualCode.trim()}>
            {processing ? <Loader2 size={16} className="spin" /> : <ScanLine size={16} />}
            {processing ? 'Validando' : 'Validar'}
          </button>
        </form>
      </section>
    </MobileShell>
  );
}
