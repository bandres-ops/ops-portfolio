import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Clock3, CloudOff, Crosshair, ImagePlus, Keyboard, Loader2, MapPin, QrCode, Send, TriangleAlert, X, XCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { BrowserQRCodeReader } from '@zxing/library';
import api from '../services/api';
import { MobileShell } from '../components/MobileShell';
import ScannerResultOverlay from '../components/scanner/ScannerResultOverlay';
import { useScannerFeedback } from '../hooks/useScannerFeedback';
import { enqueueScan, countPendingScans, flushQueue, isOfflineQueueSupported } from '../services/offlineScanQueue';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { captureCurrentLocation } from '../services/incidentLocation';
import { hasEffectivePermission } from '../services/permissions';

const RESULT_META = {
  kit_only: { label: 'QR para retiro de kit; ingresá con tu carnet', icon: TriangleAlert, className: 'warning' },
  valid: { label: 'Valido', icon: CheckCircle2, className: 'success' },
  already_used: { label: 'Ya utilizado', icon: Clock3, className: 'warning' },
  invalid: { label: 'Invalido', icon: XCircle, className: 'danger' },
  unpaid: { label: 'Pendiente de pago', icon: TriangleAlert, className: 'warning' },
  no_registration: { label: 'Sin inscripción para este evento', icon: XCircle, className: 'danger' },
};

// Maps a server scan result (or a local offline outcome) to the full-screen
// overlay shape. `valid` is the only success; everything else must be read and
// dismissed by the operator.
const OVERLAY_BY_STATUS = {
  valid: { type: 'success', title: 'Válido' },
  already_used: { type: 'warning', title: 'Ya utilizado' },
  unpaid: { type: 'warning', title: 'Pendiente de pago' },
  kit_only: { type: 'warning', title: 'Retiro de kit' },
  invalid: { type: 'danger', title: 'Inválido' },
  no_registration: { type: 'danger', title: 'Sin inscripción' },
};

const buildOverlay = (result) => {
  const mapped = OVERLAY_BY_STATUS[result?.status] || { type: 'danger', title: 'No validado' };
  return {
    ...mapped,
    message: result?.message || RESULT_META[result?.status]?.label || '',
    participantName: result?.registration?.full_name || null,
    meta: result?.registration?.ticket_type || null,
  };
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

const INCIDENT_TYPES = [['MEDICAL', 'Médico'], ['SECURITY', 'Seguridad'], ['LOGISTICS', 'Logística'], ['LOST_PERSON', 'Persona perdida'], ['VEHICLE', 'Vehículo'], ['INFRASTRUCTURE', 'Infraestructura'], ['OTHER', 'Otro']];
const INCIDENT_SEVERITIES = [['LOW', 'Baja'], ['MEDIUM', 'Media'], ['HIGH', 'Alta'], ['CRITICAL', 'Crítica']];
const requestKey = () => globalThis.crypto?.randomUUID?.() || `incident-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function QuickIncidentSheet({ eventId, onClose }) {
  const toast = useToast();
  const photoInputRef = useRef(null);
  const [form, setForm] = useState({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', locationLabel: '', latitude: '', longitude: '' });
  const [locationState, setLocationState] = useState('idle');
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const useCurrentLocation = async () => {
    setLocationState('locating');
    setError('');
    try {
      const location = await captureCurrentLocation();
      setForm((current) => ({ ...current, latitude: location.latitude, longitude: location.longitude }));
      setLocationState('ready');
    } catch {
      setLocationState('idle');
      setError('No pudimos acceder a tu ubicación. Podés enviarlo indicando el sector manualmente.');
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const description = [form.description.trim(), form.locationLabel.trim() ? `Ubicación indicada: ${form.locationLabel.trim()}` : ''].filter(Boolean).join('\n');
      const response = await api.post(`/api/events/${eventId}/incidents`, {
        type: form.type,
        severity: form.severity,
        title: form.title.trim(),
        description,
        latitude: form.latitude || null,
        longitude: form.longitude || null,
      }, { headers: { 'Idempotency-Key': requestKey() } });
      const incident = response.data?.data?.incident;
      if (photo && incident?.id) {
        const evidence = new FormData();
        evidence.append('file', photo);
        try {
          await api.post(`/api/events/${eventId}/incidents/${incident.id}/evidence`, evidence);
        } catch {
          toast.error('El incidente fue enviado, pero no pudimos adjuntar la foto.');
        }
      }
      toast.success('Incidente reportado. Operación y administración fueron notificadas.');
      onClose();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No se pudo reportar el incidente. Revisá la conexión e intentá nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return <div role="dialog" aria-modal="true" aria-label="Reportar incidente" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,.72)', display: 'flex', alignItems: 'flex-end' }}>
    <form onSubmit={submit} style={{ width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '24px 20px calc(24px + env(safe-area-inset-bottom))', borderRadius: '28px 28px 0 0', background: 'var(--surface, #171b1d)', border: '1px solid var(--border)' }}>
      <div className="section-head"><div><span className="section-kicker"><AlertTriangle size={14} /> Reporte rápido</span><h2>Reportar incidente</h2></div><button type="button" className="ghost-icon-btn" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
      <p className="text-sm text-text-secondary" style={{ margin: '0 0 18px' }}>El incidente queda registrado y avisa a la operación del evento.</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <label>Tipo<select className="mobile-input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>{INCIDENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Gravedad<select className="mobile-input" value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>{INCIDENT_SEVERITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <label>Qué está pasando<input className="mobile-input" required maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ej.: persona necesita asistencia" /></label>
      <label>Nota <span style={{ color: 'var(--text-soft)' }}>(opcional)</span><textarea className="mobile-input incident-textarea" maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Detalles útiles para el equipo" /></label>
      <label>Ubicación o sector <span style={{ color: 'var(--text-soft)' }}>(opcional)</span><input className="mobile-input" maxLength={120} value={form.locationLabel} onChange={(event) => setForm({ ...form, locationLabel: event.target.value })} placeholder="Ej.: Acceso norte" /></label>
      <div className="incident-location-box"><div className="section-head"><div><strong><MapPin size={16} /> Ubicación actual</strong><span>Opcional. Solo se usa si la autorizás.</span></div>{form.latitude && <button type="button" className="ghost-btn" onClick={() => setForm({ ...form, latitude: '', longitude: '' })}>Quitar</button>}</div>{form.latitude ? <p className="location-state ok">Ubicación agregada</p> : <button type="button" className="ghost-btn location-button" onClick={useCurrentLocation} disabled={locationState === 'locating'}><Crosshair size={18} />{locationState === 'locating' ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}</button>}</div>
      <input ref={photoInputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => setPhoto(event.target.files?.[0] || null)} />
      <button type="button" className="ghost-btn location-button" style={{ width: '100%', marginTop: '12px' }} onClick={() => photoInputRef.current?.click()}><ImagePlus size={18} />{photo ? `Foto: ${photo.name}` : 'Agregar foto (opcional)'}</button>
      {error && <div className="inline-banner error" role="alert" style={{ marginTop: '12px' }}>{error}</div>}
      <div className="incident-form-actions"><button type="button" className="ghost-btn" onClick={onClose} disabled={submitting}>Cancelar</button><button type="submit" className="primary-btn" disabled={submitting || !form.title.trim()}>{submitting ? <><Loader2 size={17} className="spin" /> Enviando…</> : <><Send size={17} /> Enviar incidente</>}</button></div>
    </form>
  </div>;
}

export default function ScannerPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const { user } = useAuth();
  const { overlayState, showOverlay, clearOverlay, primeAudio } = useScannerFeedback();
  const videoRef = useRef(null);
  const inputRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const intervalRef = useRef(null);
  const lockRef = useRef(false);
  const lastCodeRef = useRef('');
  const cooldownRef = useRef(0);
  // Refs read inside the detection interval closure (avoids stale state).
  const processingRef = useRef(false);
  const overlayRef = useRef(null);

  const [cameraState, setCameraState] = useState('idle');
  const [manualCode, setManualCode] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);

  // Pause auto-detection while a result overlay is on screen.
  useEffect(() => { overlayRef.current = overlayState; }, [overlayState]);
  useEffect(() => { processingRef.current = processing; }, [processing]);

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
      showOverlay(buildOverlay(nextResult));
      if (nextResult.status !== 'valid') {
        toast.error(nextResult.message || 'Revisar el resultado.');
      }
    } catch (err) {
      const isNetworkFailure = !err?.response || !navigator.onLine;

      if (isNetworkFailure && isOfflineQueueSupported()) {
        // Validation needs the server; don't admit anyone offline. Queue the
        // scan so it is reconciled on reconnect and tell the operator clearly.
        try {
          await enqueueScan({ eventId, code: normalizedCode });
          setPendingSync(await countPendingScans(eventId));
        } catch {
          // If even the queue fails, fall through to the plain error below.
        }
        const message = 'Sin conexión: el escaneo quedó en cola y se sincronizará. NO cuenta como ingreso validado.';
        setError(message);
        setResult({ status: 'queued', message, code: normalizedCode, source });
        showOverlay({ type: 'warning', title: 'Sin conexión', message, participantName: null, meta: 'Pendiente de validar' });
        toast.error('Sin conexión. Escaneo en cola, no validado.');
      } else {
        const message = normalizedCode.startsWith('idk:p1:') && isNetworkFailure
          ? 'No se pudo verificar el QR permanente. Este código requiere conexión y no se autorizó el ingreso.'
          : err.response?.data?.error?.message || 'No se pudo consultar el backend.';
        setError(message);
        setResult({ status: 'invalid', message, code: normalizedCode, source });
        showOverlay({ type: 'danger', title: 'No validado', message, participantName: null, meta: null });
        toast.error(message);
      }
    } finally {
      setProcessing(false);
      setManualCode('');
      // Intentionally no inputRef focus: on mobile it reopens the keyboard and
      // covers the camera after every scan.
    }
  };

  // Keep the latest submitCode reachable from the detection interval closure.
  const submitRef = useRef(null);
  submitRef.current = submitCode;

  const startCamera = async () => {
    setError('');
    // Unlock audio on the same user gesture that starts the camera (iOS).
    primeAudio();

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

      // zxing decodes QR in pure JS, so detection works on iOS Safari and
      // Firefox, where the BarcodeDetector API does not exist.
      if (!detectorRef.current) {
        detectorRef.current = new BrowserQRCodeReader();
      }

      setCameraState('active');
    } catch (err) {
      setCameraState('error');
      setError(err?.name === 'NotAllowedError' ? 'Permiso de camara denegado.' : 'No se pudo activar la camara.');
    }
  };

  useEffect(() => {
    startCamera();

    return () => {
      stopCamera();
      try { detectorRef.current?.reset?.(); } catch { /* best effort */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconcile queued offline scans when connectivity returns.
  useEffect(() => {
    if (!eventId || !isOfflineQueueSupported()) return undefined;

    let cancelled = false;
    const refreshPending = async () => {
      const count = await countPendingScans(eventId);
      if (!cancelled) setPendingSync(count);
    };

    const sync = async () => {
      const { synced, remaining } = await flushQueue(eventId, (code, scannedAt) =>
        api.post(`/api/events/${eventId}/scanner/scan`, { code, scannedAt }));
      if (cancelled) return;
      setPendingSync(remaining);
      if (synced > 0) toast.success(`Se sincronizaron ${synced} escaneo(s) en cola.`);
    };

    refreshPending();
    const onOnline = () => { sync(); };
    window.addEventListener('online', onOnline);
    if (navigator.onLine) sync();

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  useEffect(() => {
    if (cameraState !== 'active' || !detectorRef.current) {
      return undefined;
    }

    intervalRef.current = window.setInterval(async () => {
      // Skip while busy or while a result overlay is on screen.
      if (lockRef.current || processingRef.current || overlayRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      lockRef.current = true;

      try {
        const detection = await detectorRef.current.decode(video);
        const rawValue = detection?.getText?.();
        if (rawValue) {
          await submitRef.current?.(rawValue, 'camera');
        }
      } catch {
        // zxing throws NotFoundException when no QR is in frame — ignore.
      } finally {
        lockRef.current = false;
      }
    }, 500);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [cameraState]);

  const meta = result ? RESULT_META[result.status] : null;
  const ResultIcon = meta?.icon || QrCode;
  const canCreateIncident = hasEffectivePermission(user?.permissions, 'incident.create');

  return (
    <MobileShell eventId={eventId}>
      <section className="scanner-card-mobile" style={{ padding: '0', overflow: 'hidden', border: 'none', borderRadius: '32px' }}>
        <div className="scanner-frame-mobile" style={{ minHeight: '50vh', border: 'none', borderRadius: '0' }}>
          {canCreateIncident && <button type="button" className="ghost-btn" onClick={() => setIncidentOpen(true)} style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 10, color: '#fff', background: 'rgba(24, 28, 30, .78)', borderColor: 'rgba(255,255,255,.2)' }}><AlertTriangle size={17} /> Incidente</button>}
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

      {pendingSync > 0 && (
        <div className="inline-banner" role="status" aria-live="polite" style={{ fontSize: '15px', padding: '14px 16px', marginTop: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <CloudOff size={18} />
          {pendingSync} escaneo(s) sin conexión en cola — se sincronizarán al recuperar la red (no validados aún).
        </div>
      )}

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
        {canCreateIncident && <button type="button" className="ghost-btn location-button" style={{ width: '100%', marginTop: '14px' }} onClick={() => setIncidentOpen(true)}><AlertTriangle size={18} /> Reportar incidente</button>}
      </section>
      {incidentOpen && <QuickIncidentSheet eventId={eventId} onClose={() => setIncidentOpen(false)} />}
      <ScannerResultOverlay overlayState={overlayState} onDismiss={clearOverlay} />
    </MobileShell>
  );
}

