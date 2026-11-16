import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  CameraOff,
  MapPin,
  CheckCircle2,
  Clock3,
  Keyboard,
  ShieldAlert,
  XCircle,
  ChevronRight,
  History,
  LogOut,
  AlertCircle,
  Flashlight,
  FlashlightOff,
  SwitchCamera,
  WifiOff,
  RefreshCw
} from 'lucide-react';

const logo = '/identifikte-isotipo-transparente.png';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from '../components/layout/Sidebar';
import { useStaffLocation } from '../hooks/useStaffLocation';
import { BrowserQRCodeReader } from '@zxing/library';
import api from '../services/api';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Loader } from '../components/ui/Loader';
import { Dialog } from '../components/ui/Dialog';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { getScannerPreferences, saveScannerPreferences } from '../utils/scannerPreferences';
import {
  getOfflineScannerStatus,
  getPendingOfflineScans,
  isOfflineScannerSupported,
  markOfflineScannerCheckedIn,
  replaceOfflineScannerCache,
  settleOfflineScan,
  validateOfflineScan,
} from '../services/offlineScannerStore';

const RESULT_META = {
  valid: {
    label: 'Valido',
    shortLabel: 'Validado',
    icon: CheckCircle2,
    tone: 'success',
    color: 'bg-[#22B982]',
  },
  already_used: {
    label: 'Ya utilizado',
    shortLabel: 'Ya usado',
    icon: Clock3,
    tone: 'warning',
    color: 'bg-[#F0A51B]',
  },
  invalid: {
    label: 'Invalido',
    shortLabel: 'No reconocido',
    icon: XCircle,
    tone: 'danger',
    color: 'bg-[#EF5B5B]',
  },
  unpaid: {
    label: 'No pagado',
    shortLabel: 'Pendiente de pago',
    icon: ShieldAlert,
    tone: 'warning',
    color: 'bg-[#F0A51B]',
  },
  no_registration: {
    label: 'Sin inscripción',
    shortLabel: 'Sin inscripción',
    icon: XCircle,
    tone: 'danger',
    color: 'bg-[#EF5B5B]',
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
  const { logout, user } = useAuth();
  const { eventId } = useParams();
  const [scannerMode, setScannerMode] = useState('entry');
  const [kitEmailCode, setKitEmailCode] = useState('');
  const [kitBusy, setKitBusy] = useState(false);
  const offlineScope = useMemo(() => ({ organizationId: user?.organizationId, userId: user?.id, eventId }), [user?.organizationId, user?.id, eventId]);
  const toast = useToast();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectLockRef = useRef(false);
  const processingRef = useRef(false);
  const cooldownRef = useRef(0);
  const lastCodeRef = useRef('');
  const searchTimeoutRef = useRef(null);
  const gpsAutoStartRef = useRef(false);
  const offlineSyncingRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState('idle'); // idle, active, error
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [facingMode, setFacingMode] = useState(() => getScannerPreferences(eventId).facingMode); // environment or user
  
  // GPS is optional for scanning staff, but enabled Pro/Enterprise teams are
  // prompted as soon as they open the scanner so walking staff appear on map.
  const { locationStatus, locationError, startGPS } = useStaffLocation(eventId, true);
  const { status: gpsEntitlementStatus, allowed: gpsAllowed } = useFeatureEntitlement(eventId, FEATURE_CODES.GPS_TRACKING);

  useEffect(() => {
    gpsAutoStartRef.current = false;
  }, [eventId]);

  useEffect(() => {
    if (gpsEntitlementStatus !== 'ready' || !gpsAllowed || gpsAutoStartRef.current) return;
    gpsAutoStartRef.current = true;
    startGPS().catch(() => {});
  }, [gpsEntitlementStatus, gpsAllowed, startGPS]);
  
  // Search & History
  const [manualCode, setManualCode] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [recentScans, setRecentScans] = useState([]);
  
  // Participant Modal
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formSchema, setFormSchema] = useState(null);
  
  // Overlay state: { type: 'success'|'error'|'warning', title: string, message: string, participantName?: string, meta?: string }
  const [overlayState, setOverlayState] = useState(null); 
  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);
  const [showMedicalInfo, setShowMedicalInfo] = useState(false);
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [incidentSaving, setIncidentSaving] = useState(false);
  const [incidentForm, setIncidentForm] = useState({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', includeLocation: true });
  const [offlineScannerStatus, setOfflineScannerStatus] = useState(null);
  const [offlineSyncing, setOfflineSyncing] = useState(false);

  const maskEmail = (email) => {
    if (!email) return '';
    const [localPart, domain] = email.split('@');
    if (!localPart || !domain) return email;
    if (localPart.length <= 1) return `*@${domain}`;
    return `${localPart[0]}${'*'.repeat(localPart.length - 1)}@${domain}`;
  };

  const maskDNI = (dni) => {
    if (!dni) return '';
    const str = String(dni);
    if (str.length <= 4) return '****';
    return `***${str.slice(-4)}`;
  };

  const [eventData, setEventData] = useState(null);
  useEffect(() => {
    api.get(`/api/events/${eventId}`)
      .then(res => setEventData(res.data.data))
      .catch(err => console.error("Error fetching event data:", err));
      
    api.get(`/api/events/${eventId}/form-schema`)
      .then(res => setFormSchema(res.data.data))
      .catch(err => console.error("Error fetching form schema:", err));
  }, [eventId]);

  const handleMedicalReveal = async () => {
    if (!selectedParticipant) return;
    try {
      await api.post(`/api/events/${eventId}/scanner/${selectedParticipant.id}/audit-medical`);
    } catch (err) {
      console.error("Error logging medical info access:", err);
    } finally {
      setShowMedicalInfo(true);
    }
  };

  const getCurrentIncidentLocation = () => new Promise((resolve) => {
    if (!incidentForm.includeLocation || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });

  const submitIncident = async (event) => {
    event.preventDefault();
    const title = incidentForm.title.trim();
    if (!title) {
      toast.error('Ingresá un título breve para el incidente.');
      return;
    }
    setIncidentSaving(true);
    try {
      const location = await getCurrentIncidentLocation();
      await api.post(`/api/events/${eventId}/incidents`, {
        type: incidentForm.type,
        severity: incidentForm.severity,
        title,
        description: incidentForm.description.trim(),
        ...(location || {}),
      }, { headers: { 'Idempotency-Key': crypto.randomUUID() } });
      toast.success('Incidente registrado. Administración recibió la alerta.');
      setIncidentDialogOpen(false);
      setIncidentForm({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', includeLocation: true });
    } catch (error) {
      toast.error(error?.response?.data?.error?.message || 'No pudimos registrar el incidente. Intentá nuevamente.');
    } finally {
      setIncidentSaving(false);
    }
  };

  const stopCamera = (status = 'idle') => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraStatus(status);
    setTorchSupported(false);
    setTorchEnabled(false);
  };

  const startCamera = async (mode = facingMode) => {
    stopCamera('idle'); // Ensure previous is stopped cleanly

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error');
      showOverlay('error', 'Error de cámara', 'Necesitamos acceso a la cámara para escanear códigos.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: mode,
          width: { ideal: 720 },
          height: { ideal: 720 }
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setCameraStatus('active');
      setFacingMode(mode);
      try { saveScannerPreferences(eventId, { facingMode: mode }); } catch { /* Camera operation should not depend on browser storage. */ }

      // Check if torch is supported
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? track.getCapabilities() : {};
      if (capabilities.torch) {
        setTorchSupported(true);
      } else {
        setTorchSupported(false);
      }
    } catch (err) {
      console.error(err);
      setCameraStatus('error');
      showOverlay('error', 'Error de cámara', 'Necesitamos acceso a la cámara para escanear códigos.');
    }
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;

    try {
      const newTorchState = !torchEnabled;
      await track.applyConstraints({
        advanced: [{ torch: newTorchState }]
      });
      setTorchEnabled(newTorchState);
    } catch (err) {
      console.error('Error toggling torch:', err);
    }
  };

  const toggleCamera = () => {
    const newMode = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(newMode);
  };

  const showOverlay = (type, title, message, participantName = null, meta = null) => {
    setOverlayState({ type, title, message, participantName, meta });
    if (navigator.vibrate) {
      if (type === 'success') navigator.vibrate([200]);
      else navigator.vibrate([50, 50, 50]);
    }
    
    // Auto-close success overlays
    if (type === 'success') {
      setTimeout(() => {
        setOverlayState(null);
      }, 2000);
    }
  };

  const refreshOfflineScannerStatus = useCallback(async () => {
    if (!isOfflineScannerSupported()) return null;
    const status = await getOfflineScannerStatus(offlineScope);
    setOfflineScannerStatus(status);
    return status;
  }, [offlineScope]);

  const downloadOfflineScannerCache = useCallback(async () => {
    if (!isOfflineScannerSupported() || !navigator.onLine) return;
    const records = [];
    let offset = 0;
    do {
      const { data } = await api.get(`/api/events/${eventId}/scanner/offline-cache`, {
        params: { offset, limit: 1000 },
      });
      const page = data?.data || {};
      records.push(...(page.records || []));
      offset = page.nextOffset;
    } while (offset !== null && offset !== undefined);
    const status = await replaceOfflineScannerCache(offlineScope, records);
    setOfflineScannerStatus(status);
  }, [eventId, offlineScope]);

  const syncOfflineScans = useCallback(async () => {
    if (!isOfflineScannerSupported() || !navigator.onLine || offlineSyncingRef.current) return;
    offlineSyncingRef.current = true;
    setOfflineSyncing(true);
    try {
      const pendingScans = await getPendingOfflineScans(offlineScope);
      for (const scan of pendingScans) {
        try {
          const { data } = await api.post(`/api/events/${eventId}/scanner/scan`, {
            code: scan.code,
            clientScanId: scan.id,
            offlineScannedAt: scan.scanned_at,
          });
          const result = data?.data || {};
          await settleOfflineScan(
            offlineScope,
            scan.id,
            result.status === 'valid' ? 'synced' : 'conflict',
            result.message || null,
          );
        } catch (error) {
          if (!error?.response) break;
          await settleOfflineScan(offlineScope, scan.id, 'conflict', error?.response?.data?.error?.message || 'No se pudo confirmar el ingreso.');
        }
      }
      await refreshOfflineScannerStatus();
    } finally {
      offlineSyncingRef.current = false;
      setOfflineSyncing(false);
    }
  }, [eventId, offlineScope, refreshOfflineScannerStatus]);

  const prepareOfflineScanner = useCallback(async () => {
    if (!isOfflineScannerSupported()) return;
    try {
      await refreshOfflineScannerStatus();
      if (!navigator.onLine) return;
      await syncOfflineScans();
      await downloadOfflineScannerCache();
    } catch (error) {
      console.warn('No se pudo actualizar la caché cifrada del escáner.', error);
      await refreshOfflineScannerStatus().catch(() => {});
    }
  }, [downloadOfflineScannerCache, refreshOfflineScannerStatus, syncOfflineScans]);

  useEffect(() => {
    if (!isOfflineScannerSupported()) return undefined;
    void prepareOfflineScanner();
    const handleOnline = () => { void prepareOfflineScanner(); };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [prepareOfflineScanner]);

  const submitCode = async (rawCode, method = 'camera') => {
    const normalizedCode = normalizeScannerCode(rawCode);
    if (!normalizedCode) return;

    if (processingRef.current) return;
    if (lastCodeRef.current === normalizedCode && Date.now() < cooldownRef.current) return;

    lastCodeRef.current = normalizedCode;
    // Base cooldown
    cooldownRef.current = Date.now() + 3000;
    processingRef.current = true;

    try {
      if (scannerMode === 'kits') {
        setKitBusy(true);
        if (!kitEmailCode) {
          if (!/^idk:v[12]:/.test(normalizedCode)) {
            showOverlay('error', 'Presentá el QR del correo', 'Primero escaneá el QR de la inscripción.');
            return;
          }
          const { data } = await api.post(`/api/events/${eventId}/kits/lookup`, { code: normalizedCode });
          const kit = data?.data;
          if (kit?.deliveredAt) { showOverlay('warning', 'Kit ya entregado', `Entregado el ${formatDateTime(kit.deliveredAt)}`, kit.registration?.full_name); return; }
          if (!kit?.cardNumber) { showOverlay('error', 'Falta preparar el carnet', 'La organización debe emitir y preparar el carnet de este participante antes de entregar el kit.', kit?.registration?.full_name); return; }
          setKitEmailCode(normalizedCode);
          showOverlay('warning', 'Ahora escaneá el carnet', `Todavía no se registró la entrega. Buscá el carnet ${kit.cardNumber} y escanealo para confirmar.`, kit.registration?.full_name);
          return;
        }
        const { data } = await api.post(`/api/events/${eventId}/kits/deliver`, { code: kitEmailCode, cardCode: normalizedCode });
        setKitEmailCode('');
        showOverlay('success', 'Kit entregado', 'La entrega quedó registrada. El ingreso al evento se registra por separado.', data?.data?.registration?.full_name);
        return;
      }
      if (/^idk:v[12]:/.test(normalizedCode)) {
        showOverlay('warning', 'QR para retiro de kit', 'Elegí Retiro de kits. Para ingresar al evento usá el carnet.');
        return;
      }
      const { data } = await api.post(`/api/events/${eventId}/scanner/scan`, { code: normalizedCode });
      const result = data?.data || {};
      const status = result.status || 'invalid';
      
      const newScan = {
        id: result.registration?.id || Date.now().toString(),
        code: normalizedCode,
        status,
        message: result.message,
        registration: result.registration,
        scannedAt: new Date().toISOString()
      };

      setRecentScans(prev => {
        if (prev.length > 0 && prev[0].code === newScan.code && prev[0].status === newScan.status) {
          return prev;
        }
        return [newScan, ...prev].slice(0, 20);
      });

      if (status === 'valid') {
        if (!normalizedCode.startsWith('idk:p1:')) {
          void markOfflineScannerCheckedIn(offlineScope, normalizedCode, result.checkedInAt).catch(() => {});
        }
        // Enforce cooldown after success so we don't scan it again immediately
        cooldownRef.current = Date.now() + 5000; 
        showOverlay('success', 'Acceso válido', 'Ingreso registrado correctamente.', result.registration?.full_name, result.registration?.ticket_type?.name || 'Entrada General');
      } else if (status === 'already_used') {
        showOverlay('warning', 'Este código ya fue utilizado', `El ingreso se registró el ${formatDateTime(result.registration?.checked_in_at)}`, result.registration?.full_name);
      } else if (status === 'no_registration') {
        showOverlay('error', 'Sin inscripción para este evento', result.message || 'El participante no tiene una inscripción vinculada a este evento.', result.participant?.full_name);
      } else if (status === 'wrong_event') {
        showOverlay('error', 'Este código pertenece a otro evento', 'El ticket no es válido para este evento.');
      } else if (status === 'invalid' || status === 'not_found') {
        showOverlay('error', 'No encontramos una entrada asociada a este código', 'Por favor, verificá que el QR sea correcto.');
      } else {
        showOverlay('error', 'No pudimos reconocer este código QR', result.message || 'Verificá el código e intentá nuevamente.');
      }
    } catch (err) {
      if (scannerMode === 'kits') {
        if (err?.response?.data?.error?.code === 'KIT_ALREADY_DELIVERED') {
          setKitEmailCode('');
          showOverlay('warning', 'Kit ya entregado', 'La entrega ya está registrada. No entregues otro kit.');
          return;
        }
        showOverlay('error', 'No pudimos confirmar la entrega', err?.response?.data?.error?.message || 'Se necesita conexión. Consultá el estado del retiro antes de entregar el kit.');
        return;
      }
      if (!normalizedCode.startsWith('idk:p1:')) console.error(err);
      if (normalizedCode.startsWith('idk:p1:') && (!navigator.onLine || !err?.response)) {
        showOverlay('error', 'No se pudo verificar el QR permanente', 'Este código requiere conexión al servidor. No se autorizó el ingreso.');
        return;
      }
      const canUseOfflineCache = isOfflineScannerSupported() && (!navigator.onLine || !err?.response);
      if (canUseOfflineCache) {
        try {
          const offlineResult = await validateOfflineScan(offlineScope, normalizedCode);
          const registration = offlineResult.registration;
          if (offlineResult.status === 'valid') {
            setOfflineScannerStatus((current) => ({ ...(current || {}), supported: true, ready: true, pending: offlineResult.pending }));
            setRecentScans((previous) => [{
              id: offlineResult.id,
              code: normalizedCode,
              status: 'valid',
              message: 'Ingreso guardado sin conexión',
              registration: { ...registration, checked_in: true, checked_in_at: offlineResult.scannedAt },
              scannedAt: offlineResult.scannedAt,
            }, ...previous].slice(0, 20));
            cooldownRef.current = Date.now() + 5000;
            showOverlay('success', 'Acceso validado sin conexión', 'Quedó guardado de forma cifrada y se confirmará al recuperar señal.', registration?.full_name, registration?.ticket_type || 'Entrada General');
            return;
          }
          if (offlineResult.status === 'already_used') {
            showOverlay('warning', 'Este código ya fue utilizado', `Se registró el ingreso el ${formatDateTime(registration?.checked_in_at)}`, registration?.full_name);
            return;
          }
          if (offlineResult.status === 'cache_expired') {
            showOverlay('error', 'Caché vencida', 'Conectá este teléfono para actualizar las entradas antes de seguir escaneando.');
            return;
          }
          if (offlineResult.status === 'invalid') {
            showOverlay('error', 'No reconocemos este código', 'No está en las entradas descargadas para este evento.');
            return;
          }
        } catch (offlineError) {
          console.error('No se pudo validar el escaneo sin conexión.', offlineError);
        }
      }
      showOverlay('error', 'Error de conexión', 'No pudimos validar el código. Revisá tu conexión e intentá nuevamente.');
    } finally {
      processingRef.current = false;
      setKitBusy(false);
      setManualCode('');
      setSearchResults([]);
    }
  };

  const handleSearch = (query) => {
    setManualCode(query);
    
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    
    if (!query || query.length < 3) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    
    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const { data } = await api.get(`/api/events/${eventId}/registrations`, {
          params: { search: query, limit: 10, skipStats: true }
        });
        setSearchResults(data?.data?.registrations || []);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearching(false);
      }
    }, 200);
  };

  const openParticipantModal = (participant) => {
    setSelectedParticipant(participant);
    setShowMedicalInfo(false);
    setIsModalOpen(true);
  };

  const toggleCheckIn = async (registration, newCheckedInState) => {
    try {
      if (newCheckedInState) {
         setIsModalOpen(false);
         await submitCode(registration.qrCodeValue || registration.qr_code, 'manual');
         return;
      } else {
         toast.error("Revertir ingreso no está completamente implementado en el backend.");
         return;
      }
      
    } catch (err) {
      toast.error("Error al actualizar estado");
      console.error(err);
    }
  };

  useEffect(() => {
    if (cameraStatus !== 'active' || !detectorRef.current) return;

    scanTimerRef.current = window.setInterval(async () => {
      if (detectLockRef.current || processingRef.current || overlayState) return;

      try {
        const video = videoRef.current;
        if (!video || video.readyState !== 4) return;
        
        detectLockRef.current = true;
        const result = await detectorRef.current.decode(video);
        const rawValue = result?.getText();
        if (rawValue) await submitCode(rawValue, 'camera');
      } catch (err) {
        // Ignoramos cuando no encuentra QR
      } finally {
        detectLockRef.current = false;
      }
    }, 500);

    return () => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
    };
  }, [cameraStatus, eventId, overlayState, scannerMode, kitEmailCode]);

  useEffect(() => {
    detectorRef.current = new BrowserQRCodeReader();
    startCamera();
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        startCamera(facingMode);
      } else {
        stopCamera('paused');
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopCamera();
    };
  }, []);

  const mappedCustomFields = useMemo(() => {
    if (!selectedParticipant || !selectedParticipant.additional_data || !formSchema) return [];
    const fields = [];
    const addData = selectedParticipant.additional_data;
    
    const schema = formSchema.registrationFormSchema || formSchema;
    
    const normalize = (str) => str ? str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
    const allowedKeywords = ['contacto', 'emergencia', 'alergia', 'medicacion', 'medica', 'medico', 'dni'];

    const processField = (field) => {
      const normLabel = normalize(field.label);
      const isAllowed = allowedKeywords.some(kw => normLabel.includes(kw));
      
      if (!isAllowed) return;

      if (addData[field.key] !== undefined && addData[field.key] !== null) {
        let displayValue = addData[field.key];
        
        if (normLabel.includes('dni') || normLabel.includes('documento')) {
          displayValue = maskDNI(displayValue);
        }
        
        fields.push({
          label: field.label,
          value: displayValue,
          type: field.type,
          price: null
        });
      }
    };
    
    if (schema.sections) {
      schema.sections.forEach(section => {
        section.fields?.forEach(processField);
      });
    } else if (schema.fields) {
      schema.fields.forEach(processField);
    }
    
    return fields;
  }, [selectedParticipant, formSchema]);

  return (
    <div className="flex h-dvh bg-black overflow-hidden relative font-sans">
      
      {/* SIDEBAR (Only visible on large screens really) */}
      <div className="shrink-0 bg-background h-full border-r border-[#30383A]">
        <Sidebar eventId={eventId} />
      </div>
      
      {/* SCANNER CONTAINER */}
      <div className="flex-1 flex flex-col relative min-w-0 bg-[#121416]">
        
        <div className="absolute left-4 right-4 top-24 z-40 flex flex-wrap items-center gap-2">
            <label className="rounded-lg bg-[#1A1E1F] p-2 text-sm text-white">
              Operación
              <select aria-label="Operación del escáner" disabled={kitBusy} value={scannerMode} onChange={(event) => { setScannerMode(event.target.value); setKitEmailCode(''); lastCodeRef.current = ''; cooldownRef.current = 0; }} className="ml-2 bg-[#1A1E1F]">
                <option value="entry">Ingreso con carnet</option>
                <option value="kits">Retiro de kits</option>
              </select>
            </label>
            {scannerMode === 'kits' && kitEmailCode && <button type="button" disabled={kitBusy} onClick={() => { setKitEmailCode(''); lastCodeRef.current = ''; cooldownRef.current = 0; }} className="rounded-lg bg-[#1A1E1F] p-2 text-sm text-white">Cancelar retiro</button>}
        </div>

        {/* HEADER */}
        <div className="absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-4 pointer-events-auto bg-gradient-to-b from-[#121416]/90 to-transparent">
            <div className="flex items-center bg-[#1A1E1F]/80 backdrop-blur-md py-2 px-4 rounded-full border border-[#30383A]">
              <img src="/identifikte-logo-blanco.svg" alt="IDENTIFIKTE" className="h-4 w-auto object-contain" />
            </div>

          <div className="flex items-center gap-2">
            {offlineScannerStatus?.supported && (
              <button
                onClick={() => void prepareOfflineScanner()}
                className={`flex h-10 items-center gap-2 rounded-full border px-3 text-xs font-bold backdrop-blur-md transition-all ${
                  navigator.onLine
                    ? 'border-[#22B982]/30 bg-[#22B982]/15 text-[#22B982]'
                    : 'border-[#F0A51B]/40 bg-[#F0A51B]/15 text-[#F0A51B]'
                }`}
                aria-label="Comprobar conexión del escáner"
                title={navigator.onLine
                  ? 'Los carnets y las entregas de kits requieren verificación con el servidor.'
                  : 'Conectá el dispositivo para validar carnets o entregar kits.'}
              >
                {offlineSyncing ? <RefreshCw size={15} className="animate-spin" /> : <WifiOff size={15} />}
                <span className="hidden sm:inline">{navigator.onLine ? 'Verificación en línea' : 'Conexión requerida'}</span>
              </button>
            )}
            <button
              onClick={() => setIncidentDialogOpen(true)}
              className="flex items-center gap-2 rounded-full border border-[#EF5B5B]/50 bg-[#EF5B5B]/15 px-3 py-2 text-sm font-bold text-[#FF7979] backdrop-blur-md transition-all hover:bg-[#EF5B5B]/25"
              aria-label="Reportar incidente"
              title="Reportar incidente"
            >
              <ShieldAlert size={17} />
              <span className="hidden sm:inline">Incidente</span>
            </button>
            {gpsEntitlementStatus === 'ready' && gpsAllowed && <button
              onClick={() => {
                if (locationStatus !== 'success' && locationStatus !== 'loading') {
                  startGPS();
                }
              }}
              className={`flex items-center justify-center w-10 h-10 rounded-full backdrop-blur-md transition-all border ${
              locationStatus === 'success' ? 'bg-[#22B982]/20 text-[#22B982] border-[#22B982]/30' : 
              locationStatus === 'error' ? 'bg-[#EF5B5B]/20 text-[#EF5B5B] border-[#EF5B5B]/30' : 
              locationStatus === 'loading' ? 'bg-[#F0A51B]/20 text-[#F0A51B] border-[#F0A51B]/30' :
              'bg-[#1A1E1F]/80 text-[#F5F7F6]/60 border-[#30383A]'
            }`}
              aria-label={`Estado GPS: ${locationStatus === 'success' ? 'activo' : locationStatus === 'offline' ? 'sin conexion' : locationStatus}`}
              title={`GPS: ${locationStatus === 'success' ? 'activo' : locationStatus === 'offline' ? 'sin conexion, guardando para reintento' : locationStatus}`}
            >
              <MapPin size={18} className={locationStatus === 'loading' ? 'animate-pulse' : ''} />
            </button>}
            
            {torchSupported && (
              <button 
                onClick={toggleTorch}
                className={`w-10 h-10 flex items-center justify-center rounded-full backdrop-blur-md transition-all border ${torchEnabled ? 'bg-[#22B982]/20 text-[#22B982] border-[#22B982]/30' : 'bg-[#1A1E1F]/80 text-[#F5F7F6]/90 border-[#30383A]'}`}
                aria-label="Linterna"
              >
                {torchEnabled ? <Flashlight size={18} /> : <FlashlightOff size={18} />}
              </button>
            )}

            <button 
              onClick={toggleCamera}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[#1A1E1F]/80 border border-[#30383A] backdrop-blur-md text-[#F5F7F6]/90 transition-all"
              aria-label="Cambiar Cámara"
            >
              <SwitchCamera size={18} />
            </button>

            <button 
              onClick={() => logout()}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[#1A1E1F]/80 border border-[#30383A] backdrop-blur-md text-[#F5F7F6]/90 transition-all"
              aria-label="Cerrar sesión"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>

        {/* FULL SCREEN CAMERA */}
        <div className="absolute inset-0 z-0 bg-black">
          <video
            ref={videoRef}
            className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
            playsInline
            muted
            autoPlay
          />
          {cameraStatus !== 'active' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center bg-[#121416] z-20">
              <div className="w-20 h-20 rounded-full bg-[#EF5B5B]/10 flex items-center justify-center mb-2">
                 <CameraOff size={40} className="text-[#EF5B5B] opacity-90" />
              </div>
              <h3 className="text-xl font-bold tracking-wider text-[#F5F7F6]">Cámara inactiva</h3>
              <p className="text-sm text-[#A7AFAC] max-w-xs mb-4">No se detectaron permisos de cámara o hubo un error al iniciar.</p>
              <Button onClick={() => startCamera()} variant="primary" className="min-h-[56px] w-full text-lg">
                Reintentar
              </Button>
            </div>
          )}
          
          {/* Scanner Guide Overlay */}
          <div className="absolute inset-0 pointer-events-none z-10 flex flex-col items-center justify-center pb-[10dvh]">
            <div className="relative w-[260px] h-[260px] md:w-[320px] md:h-[320px] rounded-3xl shadow-[0_0_0_9999px_rgba(18,20,22,0.85)] border-2 border-[#22B982]/20">
              {/* Corner brackets */}
              <div className="absolute top-[-2px] left-[-2px] w-12 h-12 border-t-4 border-l-4 border-[#22B982] rounded-tl-3xl" />
              <div className="absolute top-[-2px] right-[-2px] w-12 h-12 border-t-4 border-r-4 border-[#22B982] rounded-tr-3xl" />
              <div className="absolute bottom-[-2px] left-[-2px] w-12 h-12 border-b-4 border-l-4 border-[#22B982] rounded-bl-3xl" />
              <div className="absolute bottom-[-2px] right-[-2px] w-12 h-12 border-b-4 border-r-4 border-[#22B982] rounded-br-3xl" />
              
              {/* Laser / Loading */}
              {processingRef.current ? (
                <div className="absolute inset-0 flex items-center justify-center bg-[#22B982]/10 rounded-3xl">
                  <Loader size={40} className="text-[#22B982]" decorative />
                </div>
              ) : (
                <div className="absolute top-0 left-4 right-4 h-0.5 bg-[#22B982]/80 shadow-[0_0_8px_#22B982] animate-[scan_2.5s_ease-in-out_infinite]" />
              )}
            </div>
            <div className="mt-8 flex flex-col items-center">
              {processingRef.current ? (
                <span className="text-sm font-semibold text-[#F5F7F6] tracking-wide px-4 py-2 bg-[#1A1E1F] rounded-full border border-[#30383A] animate-pulse">
                  Procesando código...
                </span>
              ) : (
                <span className="text-sm font-semibold text-[#F5F7F6] tracking-wide px-4 py-2 bg-[#1A1E1F] rounded-full border border-[#30383A]">
                  Escaneando...
                </span>
              )}
            </div>
          </div>
        </div>

        {/* VALIDATION OVERLAY (Bottom Sheet Card Style) */}
        {overlayState && (
          <div className="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-200 bg-black/40 backdrop-blur-sm">
            <div className={`w-full max-w-sm rounded-3xl p-6 flex flex-col shadow-2xl bg-[#1A1E1F] border-2 animate-in slide-in-from-bottom-8 ${overlayState.type === 'success' ? 'border-[#22B982]' : overlayState.type === 'warning' ? 'border-[#F0A51B]' : 'border-[#EF5B5B]'}`}>
              
              <div className="flex flex-col items-center text-center mb-4">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${overlayState.type === 'success' ? 'bg-[#22B982]/20 text-[#22B982]' : overlayState.type === 'warning' ? 'bg-[#F0A51B]/20 text-[#F0A51B]' : 'bg-[#EF5B5B]/20 text-[#EF5B5B]'}`}>
                  {overlayState.type === 'success' ? (
                    <CheckCircle2 size={40} />
                  ) : overlayState.type === 'warning' ? (
                    <ShieldAlert size={40} />
                  ) : (
                    <XCircle size={40} />
                  )}
                </div>
                
                <h2 className={`text-2xl font-bold tracking-tight mb-2 ${overlayState.type === 'success' ? 'text-[#22B982]' : overlayState.type === 'warning' ? 'text-[#F0A51B]' : 'text-[#EF5B5B]'}`}>
                  {overlayState.title}
                </h2>
                
                <p className="text-base text-[#F5F7F6] opacity-90">
                  {overlayState.message}
                </p>
              </div>

              {overlayState.participantName && (
                <div className="bg-[#121416] border border-[#30383A] rounded-2xl p-4 my-2 flex flex-col items-center">
                  <span className="text-sm font-semibold text-[#A7AFAC] uppercase tracking-widest mb-1">Asistente</span>
                  <span className="text-lg font-bold text-[#F5F7F6] text-center">{overlayState.participantName}</span>
                  {overlayState.meta && (
                    <span className="text-sm text-[#22B982] font-semibold mt-1">{overlayState.meta}</span>
                  )}
                  {overlayState.type === 'success' && (
                    <span className="text-xs text-[#747D79] mt-2">{formatDateTime(new Date())}</span>
                  )}
                </div>
              )}
              
              {overlayState.type !== 'success' && (
                <Button className="w-full mt-4 min-h-[56px] text-lg font-bold" variant="secondary" onClick={() => setOverlayState(null)}>
                  Escanear de nuevo
                </Button>
              )}
            </div>
          </div>
        )}

        {/* BOTTOM SHEET: MANUAL SEARCH & HISTORY */}
        <div className="absolute bottom-0 left-0 right-0 z-30 bg-[#1A1E1F] border-t border-[#30383A] rounded-t-[24px] shadow-[0_-10px_40px_rgba(0,0,0,0.5)] flex flex-col max-h-[55dvh] min-h-[30dvh]">
          {/* Drag handle */}
          <div className="w-full flex justify-center py-4">
            <div className="w-12 h-1.5 bg-[#30383A] rounded-full" />
          </div>

          <div className="flex-1 flex flex-col px-5 pb-5 overflow-hidden gap-5">
            
            {/* SEARCH INPUT */}
            <div className="relative shrink-0">
              <Keyboard className="absolute left-4 top-1/2 -translate-y-1/2 text-[#747D79]" size={18} />
              <input
                type="text"
                placeholder="Ingresar DNI o nombre manualmente"
                value={manualCode}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full pl-12 pr-4 py-3.5 bg-[#121416] text-[#F5F7F6] border border-[#30383A] rounded-xl focus:outline-none focus:border-[#22B982] text-base placeholder-[#747D79]"
              />
            </div>

            {/* LISTS */}
            <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar pr-1 -mr-1">
              {manualCode.length >= 3 ? (
                <div className="flex flex-col gap-1.5">
                  <div className="text-xs font-bold text-[#A7AFAC] uppercase tracking-wider mb-2 px-1 flex justify-between">
                    Resultados
                    {isSearching && <Loader size={14} className="text-[#22B982]" decorative />}
                  </div>
                  {searchResults.length > 0 ? searchResults.map(reg => (
                    <div key={reg.id} onClick={() => openParticipantModal(reg)} className="flex items-center justify-between py-3 border-b border-[#30383A] active:bg-[#121416] transition-colors cursor-pointer">
                      <div className="flex flex-col overflow-hidden">
                        <span className="font-bold text-[#F5F7F6] truncate">{reg.full_name}</span>
                        <span className="text-xs text-[#A7AFAC] truncate">{maskEmail(reg.email)}</span>
                      </div>
                      <div className="flex flex-col items-end shrink-0 ml-2">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${reg.checked_in ? 'bg-[#22B982]/10 text-[#22B982]' : 'bg-[#30383A]/50 text-[#A7AFAC]'}`}>
                          {reg.checked_in ? 'ACREDITADO' : 'PENDIENTE'}
                        </span>
                      </div>
                    </div>
                  )) : (
                    <div className="py-8 text-center text-[#747D79] text-sm">No encontramos resultados</div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold text-[#A7AFAC] uppercase tracking-wider mb-2 px-1">
                    Últimos escaneos
                  </div>
                  {recentScans.length > 0 ? recentScans.map(scan => (
                    <div key={scan.id} onClick={() => scan.registration && openParticipantModal(scan.registration)} className="flex items-center justify-between py-3 border-b border-[#30383A] active:bg-[#121416] transition-colors cursor-pointer">
                      <div className="flex items-center gap-3 overflow-hidden">
                         <div className={`w-1.5 h-8 rounded-full shrink-0 ${RESULT_META[scan.status]?.color || 'bg-gray-500'}`} />
                         <div className="flex flex-col overflow-hidden">
                           <span className="font-bold text-[#F5F7F6] truncate">{scan.registration?.full_name || 'Desconocido'}</span>
                           <span className="text-xs text-[#747D79] truncate">{formatDateTime(scan.scannedAt)}</span>
                         </div>
                      </div>
                      <ChevronRight size={18} className="text-[#747D79] shrink-0" />
                    </div>
                  )) : (
                    <div className="flex flex-col items-center justify-center py-8 text-[#747D79]">
                       <History size={28} className="mb-2 opacity-50" />
                       <span className="text-sm text-[#A7AFAC]">No hay escaneos recientes</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <Dialog
          isOpen={incidentDialogOpen}
          onClose={() => !incidentSaving && setIncidentDialogOpen(false)}
          className="w-full max-w-md !bg-[#1A1E1F] border border-[#30383A] rounded-3xl p-0 overflow-hidden"
        >
          <form onSubmit={submitIncident}>
            <div className="border-b border-[#30383A] p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EF5B5B]/15 text-[#EF5B5B]"><ShieldAlert size={20} /></div>
                <div><h2 className="text-lg font-bold text-[#F5F7F6]">Reportar incidente</h2><p className="text-sm text-[#A7AFAC]">Quedará registrado y se notificará a administración.</p></div>
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">Tipo<select value={incidentForm.type} onChange={(e) => setIncidentForm((current) => ({ ...current, type: e.target.value }))} className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6]"><option value="MEDICAL">Médico</option><option value="SECURITY">Seguridad</option><option value="LOGISTICS">Logística</option><option value="LOST_PERSON">Persona perdida</option><option value="VEHICLE">Vehículo</option><option value="INFRASTRUCTURE">Infraestructura</option><option value="OTHER">Otro</option></select></label>
                <label className="text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">Gravedad<select value={incidentForm.severity} onChange={(e) => setIncidentForm((current) => ({ ...current, severity: e.target.value }))} className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6]"><option value="LOW">Baja</option><option value="MEDIUM">Media</option><option value="HIGH">Alta</option><option value="CRITICAL">Crítica</option></select></label>
              </div>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">Título<input required maxLength="120" value={incidentForm.title} onChange={(e) => setIncidentForm((current) => ({ ...current, title: e.target.value }))} placeholder="Ej. Persona necesita asistencia" className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6] placeholder-[#747D79]" /></label>
              <label className="block text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">Nota opcional<textarea maxLength="2000" rows="3" value={incidentForm.description} onChange={(e) => setIncidentForm((current) => ({ ...current, description: e.target.value }))} placeholder="Qué pasó y cualquier dato útil" className="mt-2 w-full resize-none rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6] placeholder-[#747D79]" /></label>
              <label className="flex items-center gap-3 rounded-xl border border-[#30383A] bg-[#121416] p-3 text-sm text-[#F5F7F6]"><input type="checkbox" checked={incidentForm.includeLocation} onChange={(e) => setIncidentForm((current) => ({ ...current, includeLocation: e.target.checked }))} className="h-4 w-4 accent-[#22B982]" /> Adjuntar mi ubicación si está disponible</label>
            </div>
            <div className="flex justify-end gap-3 border-t border-[#30383A] p-5"><Button type="button" variant="outline" disabled={incidentSaving} onClick={() => setIncidentDialogOpen(false)}>Cancelar</Button><Button type="submit" variant="primary" disabled={incidentSaving}>{incidentSaving ? 'Enviando…' : 'Registrar incidente'}</Button></div>
          </form>
        </Dialog>

        {/* PARTICIPANT DETAIL MODAL */}
        <Dialog
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          className="max-w-md w-full !p-0 overflow-hidden flex flex-col max-h-[90dvh] !bg-[#1A1E1F] border border-[#30383A] rounded-3xl shadow-2xl"
        >
          {selectedParticipant && (() => {
            const getFullLogoUrl = (url) => {
              if (!url) return '';
              if (url.startsWith('/')) return `${API_BASE_URL}${url}`;
              return url;
            };

            const modalLogo = getFullLogoUrl(
               eventData?.settings?.logo_url || 
               eventData?.settings?.coverUrl || 
               eventData?.organization?.branding?.logo_url
            ) || logo;
            const isDefaultModalLogo = modalLogo === logo;
            
            const modalOrgName = eventData?.organization?.name || formSchema?.organizationName || 'Organización';
            const modalEventName = eventData?.name || 'Evento';

            return (
            <div className="flex flex-col h-full relative bg-[#1A1E1F] w-full">
              <div className={`p-6 relative overflow-hidden ${selectedParticipant.checked_in ? 'bg-[#22B982]/10 border-b border-[#22B982]/20' : 'bg-[#121416] border-b border-[#30383A]'}`}>
                 
                 <div className="flex flex-col items-center text-center relative z-10 mb-6 mt-2">
                   <div className="w-16 h-16 rounded-2xl shadow-md flex items-center justify-center overflow-hidden border border-[#30383A] bg-[#1A1E1F] mb-4">
                     <img 
                        src={modalLogo} 
                        alt="Logo del evento" 
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = logo;
                          e.target.className = 'max-w-full max-h-full object-contain filter brightness-0 invert opacity-50';
                        }}
                        className={`max-w-full max-h-full object-contain ${isDefaultModalLogo ? 'filter brightness-0 invert opacity-50' : ''}`} 
                     />
                   </div>
                   <span className="text-[#A7AFAC] text-[10px] font-bold uppercase tracking-widest mb-1">{modalOrgName}</span>
                   <h2 className="text-xl font-black text-[#F5F7F6] leading-tight">{modalEventName}</h2>
                 </div>

                 <div className="relative z-10 bg-[#1A1E1F] rounded-2xl p-4 border border-[#30383A] flex flex-col items-center">
                   <span className="text-sm font-semibold text-[#A7AFAC] uppercase tracking-widest mb-1">Asistente</span>
                   <h3 className="text-lg font-bold text-[#F5F7F6] text-center">{selectedParticipant.full_name}</h3>
                   <p className="text-[#A7AFAC] text-sm text-center">{maskEmail(selectedParticipant.email)}</p>
                 </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
                 <div className="flex flex-col gap-3">
                   <div className="flex items-center justify-between p-4 bg-[#121416] rounded-xl border border-[#30383A]">
                      <div className="flex flex-col">
                         <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider mb-1">Estado de Ingreso</span>
                         <span className={`text-lg font-black ${selectedParticipant.checked_in ? 'text-[#22B982]' : 'text-[#F5F7F6]'}`}>
                            {selectedParticipant.checked_in ? 'ACREDITADO' : 'NO INGRESÓ'}
                         </span>
                      </div>
                      {selectedParticipant.checked_in && (
                         <div className="text-right">
                            <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider block mb-1">Hora</span>
                            <span className="text-sm font-bold text-[#F5F7F6]">{formatDateTime(selectedParticipant.checked_in_at)}</span>
                         </div>
                      )}
                   </div>
                   {(selectedParticipant.ticket_price !== undefined && selectedParticipant.ticket_price !== null) && (
                     <div className="flex items-center justify-between p-4 bg-[#121416] rounded-xl border border-[#30383A]">
                        <div className="flex flex-col">
                           <span className="text-xs font-bold text-[#747D79] uppercase tracking-wider mb-1">Monto Pagado</span>
                           <span className="text-xl font-black text-[#F5F7F6]">
                              ${Number(Number(selectedParticipant.ticket_price) > 0 ? selectedParticipant.ticket_price : (selectedParticipant.additional_data?.total_amount || 0)).toLocaleString('es-AR')}
                           </span>
                        </div>
                     </div>
                   )}
                 </div>

                 {mappedCustomFields.length > 0 && (
                    <div className="mt-2">
                       <h3 className="text-xs font-bold text-[#EF5B5B] uppercase tracking-widest mb-3 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#EF5B5B] animate-pulse"></span>
                          Información Médica / Emergencia
                       </h3>
                       
                       {!showMedicalInfo ? (
                          <Button 
                             variant="primary" 
                             className="w-full !bg-[#EF5B5B]/10 !text-[#EF5B5B] hover:!bg-[#EF5B5B]/20 !border border-[#EF5B5B]/30 font-bold uppercase text-sm min-h-[50px] flex items-center justify-center gap-2"
                             onClick={handleMedicalReveal}
                          >
                             <AlertCircle size={16} />
                             Revelar Información
                          </Button>
                       ) : (
                          <div className="grid grid-cols-1 gap-2 animate-in fade-in duration-300">
                             {mappedCustomFields.map((field, idx) => (
                                <div key={idx} className="flex flex-col bg-[#EF5B5B]/5 p-3 rounded-xl border border-[#EF5B5B]/20">
                                   <div className="flex justify-between items-start">
                                     <span className="text-[10px] font-bold text-[#EF5B5B]/80 uppercase tracking-wider mb-1">{field.label}</span>
                                   </div>
                                   <span className="text-sm font-medium text-[#F5F7F6]">
                                      {Array.isArray(field.value) ? field.value.join(', ') : String(field.value)}
                                   </span>
                                </div>
                             ))}
                          </div>
                       )}
                    </div>
                 )}
              </div>
              
               <div className="p-5 bg-[#121416] border-t border-[#30383A] flex gap-3 relative z-20">
                 {!selectedParticipant.checked_in ? (
                    <Button className="flex-1 min-h-[50px] text-base" variant="primary" onClick={() => submitCode(selectedParticipant.qrCodeValue || selectedParticipant.qr_code, 'manual').then(() => setIsModalOpen(false))}>
                       {scannerMode === 'kits' ? 'Usar QR para retirar kit' : 'Validar Ingreso'}
                    </Button>
                 ) : (
                    <Button className="flex-1 min-h-[50px] text-base" variant="secondary" onClick={() => setUndoConfirmOpen(true)}>
                       Deshacer Ingreso
                    </Button>
                 )}
                 <Button className="flex-1 min-h-[50px] text-base" variant="outline" onClick={() => setIsModalOpen(false)}>
                    Cerrar
                 </Button>
              </div>
            </div>
          )})()}
        </Dialog>

        {undoConfirmOpen && (
          <ConfirmDialog
            onClose={() => setUndoConfirmOpen(false)}
            onConfirm={() => {
              toggleCheckIn(selectedParticipant, false);
              setUndoConfirmOpen(false);
            }}
            title="Deshacer Ingreso"
            message={`¿Estás seguro que deseas deshacer el ingreso de ${selectedParticipant?.full_name || 'este participante'}?`}
            confirmLabel="Sí, deshacer"
          />
        )}
      </div>
    </div>
  );
}

