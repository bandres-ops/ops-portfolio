import React, { useState, useEffect, useMemo } from 'react';
import { X, User, Shield, ExternalLink, Calendar, MapPin, Activity, CheckCircle, Clock } from 'lucide-react';
import { MediaPreview } from '../ui/MediaPreview';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { canUseEventSection } from '../../utils/access';
import api from '../../services/api';
import { getRegistrationPaymentOriginLabel } from '../../utils/registrationPaymentOrigin';
import { QRCodeSVG } from 'qrcode.react';

const PAY_STATUS_COLORS = {
  paid: 'bg-[#00E887]/10 text-brand-primary border-[#00E887]/30',
  pending: 'bg-semantic-warning/10 text-warning border-semantic-warning/30',
  failed: 'bg-semantic-error/10 text-danger border-semantic-error/30',
  refunded: 'bg-semantic-error/10 text-danger border-semantic-error/30',
  charged_back: 'bg-semantic-error/10 text-danger border-semantic-error/30',
  chargeback: 'bg-semantic-error/10 text-danger border-semantic-error/30',
  cancelled: 'bg-semantic-error/10 text-danger border-semantic-error/30',
};

const PAY_STATUS_LABELS = {
  paid: 'PAGADO',
  pending: 'PENDIENTE',
  failed: 'FALLIDO',
  refunded: 'REEMBOLSADO',
  charged_back: 'CONTRACARGO',
  chargeback: 'CONTRACARGO',
  cancelled: 'CANCELADO',
};

const AUDIT_TIMELINE_LABELS = {
  mark_paid: 'Pago aprobado',
  checkin_qr: 'Check-in',
  refund_registration: 'Reembolso',
  refunded: 'Reembolso',
  chargeback: 'Contracargo',
  charged_back: 'Contracargo',
  cancel_registration: 'Cancelación',
  cancelled: 'Cancelación',
  reject_registration: 'Inscripción rechazada',
  ticket_transfer_accepted: 'Transferencia de titular',
  transfer_ticket: 'Transferencia de titular',
};

const formatTimelineDate = (value) => value
  ? new Date(value).toLocaleString('es-AR')
  : 'Fecha no disponible';

// Heuristic function to categorize additional data keys
const getCategoryForLabel = (label) => {
  const lower = String(label).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  if (lower.includes('dni') || lower.includes('pasaporte') || lower.includes('documento') || lower.includes('edad') || lower.includes('nacimiento')) {
    return 'IDENTIDAD_Y_REGISTRO';
  }
  if (lower.includes('direccion') || lower.includes('localidad') || lower.includes('zona') || lower.includes('membresia')) {
    return 'CONTACTO_Y_UBICACION';
  }
  if (lower.includes('peregrinacion') || lower.includes('transporte') || lower.includes('logistica')) {
    return 'LOGISTICA_Y_PEREGRINACION';
  }
  if (lower.includes('emergencia') || lower.includes('socorro') || lower.includes('clinica') || lower.includes('alergia') || lower.includes('medicacion') || lower.includes('medica') || lower.includes('emergency') || lower.includes('medical') || lower.includes('enfermedad') || lower.includes('condicion')) {
    return 'SALUD_Y_EMERGENCIAS';
  }
  return 'INFORMACION_COMPLEMENTARIA';
};

const RegistrationDetailsModal = React.memo(function RegistrationDetailsModal({ registration, event, isOpen, onClose, onRefunded }) {
  const [activeTab, setActiveTab] = useState('perfil');
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundError, setRefundError] = useState('');
  const [registrationDetails, setRegistrationDetails] = useState(null);
  const [credentials, setCredentials] = useState([]);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [credentialsError, setCredentialsError] = useState('');
  const [oneTimeQrPayload, setOneTimeQrPayload] = useState('');
  const [credentialSaving, setCredentialSaving] = useState(false);
  const [profileSearch, setProfileSearch] = useState('');
  const [profileCandidates, setProfileCandidates] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [profileSearchLoading, setProfileSearchLoading] = useState(false);
  const [profileLinkSaving, setProfileLinkSaving] = useState(false);
  const [profileLinkError, setProfileLinkError] = useState('');
  const [profileLinkReason, setProfileLinkReason] = useState('');
  const { user } = useAuth();
  const confirm = useConfirm();

  const isHighLevelAdmin = canUseEventSection(user, 'staff.read');

  const maskEmail = (email) => {
    if (!email) return '';
    const [localPart, domain] = String(email).split('@');
    if (!localPart || !domain) return email;
    if (localPart.length <= 1) return `*@${domain}`;
    return `${localPart[0]}${'*'.repeat(localPart.length - 1)}@${domain}`;
  };

  const maskPhone = (phone) => {
    if (!phone) return '';
    const digits = String(phone).replace(/\D/g, '');
    return digits.length < 4 ? '•••' : `•••${digits.slice(-3)}`;
  };

  const maskDNI = (dni) => {
    if (!dni) return '';
    const str = String(dni);
    if (str.length <= 4) return '*'.repeat(str.length);
    return `${str.substring(0, 2)}${'*'.repeat(str.length - 4)}${str.substring(str.length - 2)}`;
  };

  const displayRegistration = {
    ...registration,
    ...(registrationDetails || {}),
    additional_data: {
      ...(registration?.additional_data || {}),
      ...(registrationDetails?.additional_data || {}),
    },
  };
  const sourceLabel = getRegistrationPaymentOriginLabel(displayRegistration, event?.registration_form_schema);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      // reset tab
      setActiveTab('perfil');
      setCredentials([]);
      setCredentialsError('');
      setOneTimeQrPayload('');
      setRegistrationDetails(null);
      setProfileSearch('');
      setProfileCandidates([]);
      setSelectedProfile(null);
      setProfileLinkError('');
      setProfileLinkReason('');
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !registration?.id || !event?.id) return undefined;

    let cancelled = false;
    const loadAuditLogs = async () => {
      setAuditLoading(true);
      setAuditError('');
      try {
        const response = await api.get(`/api/events/${event.id}/registrations/${registration.id}/history`);
        const logs = response.data?.data || [];
        if (!cancelled) {
          setAuditLogs(logs);
        }
      } catch (error) {
        // La información base de la registration sigue siendo válida aunque el historial no esté disponible.
        if (!cancelled) {
          setAuditLogs([]);
          setAuditError(error?.response?.data?.error?.message || 'No pudimos cargar el historial de esta entrada.');
        }
      } finally {
        if (!cancelled) setAuditLoading(false);
      }
    };

    void loadAuditLogs();
    return () => { cancelled = true; };
  }, [event?.id, isOpen, registration?.id]);

  useEffect(() => {
    const query = profileSearch.trim();
    const canLink = isOpen && registrationDetails && !registrationDetails.checked_in
      && ['admin', 'owner'].includes(user?.role);
    if (!canLink || query.length < 2) {
      setProfileCandidates([]);
      setProfileSearchLoading(false);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setProfileSearchLoading(true);
      try {
        const response = await api.get('/api/organization/participants', { params: { search: query, page: 1, limit: 10 } });
        if (!cancelled) setProfileCandidates(response.data?.data?.participants || []);
      } catch (error) {
        if (!cancelled) {
          setProfileCandidates([]);
          setProfileLinkError(error?.response?.data?.error?.message || 'No pudimos buscar perfiles de esta organización.');
        }
      } finally {
        if (!cancelled) setProfileSearchLoading(false);
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [isOpen, profileSearch, registrationDetails, user?.role]);

  const handleLinkRegistrationProfile = async () => {
    if (!selectedProfile || profileLinkSaving) return;
    setProfileLinkSaving(true);
    setProfileLinkError('');
    try {
      const response = await api.patch(`/api/events/${event.id}/registrations/${registration.id}/profile-link`, {
        participantProfileId: selectedProfile.id,
        ...(registrationDetails.participant_profile_id ? { previousProfileId: registrationDetails.participant_profile_id, reason: profileLinkReason } : {}),
      });
      const linked = response.data?.data;
      setRegistrationDetails((current) => ({
        ...current,
        participant_profile_id: linked.participantProfileId,
        participant_profile_name: linked.participantName,
      }));
      setSelectedProfile(null);
      setProfileCandidates([]);
      setProfileSearch('');
    } catch (error) {
      setProfileLinkError(error?.response?.data?.error?.message || 'No se pudo vincular el perfil. Actualiza y vuelve a revisar la inscripción.');
    } finally {
      setProfileLinkSaving(false);
    }
  };

  useEffect(() => {
    const profileId = registrationDetails?.participant_profile_id;
    if (!isOpen || !profileId || !['admin', 'owner'].includes(user?.role)) {
      setCredentials([]);
      setCredentialsError('');
      return undefined;
    }
    let cancelled = false;
    setCredentialsLoading(true);
    setCredentialsError('');
    api.get(`/api/organization/participant-profiles/${profileId}/credentials`)
      .then((response) => {
        if (!cancelled) setCredentials(response.data?.data?.credentials || []);
      })
      .catch((error) => {
        if (!cancelled) setCredentialsError(error?.response?.data?.error?.message || 'No pudimos cargar las credenciales permanentes.');
      })
      .finally(() => { if (!cancelled) setCredentialsLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, registrationDetails?.participant_profile_id, user?.role]);

  useEffect(() => {
    if (!isOpen || !registration?.id || !event?.id) return undefined;

    let cancelled = false;
    setRegistrationDetails(null);
    setSelectedProfile(null);
    setProfileSearch('');
    setProfileCandidates([]);
    setProfileLinkError('');
    api.get(`/api/events/${event.id}/registrations/${registration.id}/details`)
      .then((response) => {
        if (!cancelled) setRegistrationDetails(response.data?.data || null);
      })
      .catch(() => {
        if (!cancelled) setRegistrationDetails(null);
      });

    return () => { cancelled = true; };
  }, [event?.id, isOpen, registration?.id]);

  const fieldConfigs = useMemo(() => {
    if (!event?.registration_form_schema?.sections) return {};
    const configs = {};
    event.registration_form_schema.sections.forEach(section => {
      section.fields.forEach(f => {
        configs[f.key] = f;
      });
    });
    return configs;
  }, [event]);

  const timeline = useMemo(() => {
    const events = [];
    const hasAuditAction = (logAction) => auditLogs.some((log) => (log.type || log.action) === logAction);

    if (registration?.created_at) {
      events.push({
        id: 'created',
        label: 'Entrada creada',
        timestamp: registration.created_at,
      });
    }

    if (registration?.paid_at && registration.payment_status === 'paid' && !hasAuditAction('mark_paid')) {
      events.push({
        id: 'paid',
        label: sourceLabel === 'Cortesía' ? 'Entrada confirmada' : 'Pago aprobado',
        timestamp: registration.paid_at,
      });
    }

    if (registration?.checked_in && registration.checked_in_at && !hasAuditAction('checkin_qr')) {
      events.push({
        id: 'checkin',
        label: 'Check-in',
        timestamp: registration.checked_in_at,
      });
    }

    auditLogs.forEach((log) => {
      const action = log.type || log.action;
      const label = log.label || AUDIT_TIMELINE_LABELS[action];
      if (!label) return;
      events.push({
        id: `audit-${log.id}`,
        label,
        timestamp: log.timestamp,
        actor: log.actor || log.user_name,
        details: log.details || null,
      });
    });

    return events.sort((left, right) => {
      if (!left.timestamp) return 1;
      if (!right.timestamp) return -1;
      return new Date(left.timestamp) - new Date(right.timestamp);
    });
  }, [auditLogs, registration, sourceLabel]);

  if (!isOpen || !registration) return null;

  const getMappedValue = (key, rawValue) => {
    const f = fieldConfigs[key];
    if (f && f.options && Array.isArray(f.options)) {
      if (Array.isArray(rawValue)) {
        return rawValue.map(val => {
          const opt = f.options.find(o => o.value === val);
          return opt ? opt.label : val;
        }).join(', ');
      }
      const opt = f.options.find(o => o.value === rawValue);
      if (opt) return opt.label;
    }
    return rawValue;
  };

  // Process additional data
  const additionalData = displayRegistration.additional_data || {};
  const documentNumber = displayRegistration.document_number
    || additionalData.document_number
    || additionalData.dni
    || additionalData.documento
    || additionalData.document;
  const categories = {
    IDENTIDAD_Y_REGISTRO: [],
    CONTACTO_Y_UBICACION: [],
    LOGISTICA_Y_PEREGRINACION: [],
    SALUD_Y_EMERGENCIAS: [],
    INFORMACION_COMPLEMENTARIA: [],
  };

  const standardKeys = new Set(['full_name', 'email', 'password', 'phone']);
  const processedKeys = new Set();

  if (event?.registration_form_schema?.sections) {
    event.registration_form_schema.sections.forEach(section => {
      section.fields.forEach(f => {
        if (f.type === 'paragraph' || f.type === 'title' || standardKeys.has(f.key) || ['document_number', 'dni', 'documento', 'document'].includes(f.key)) return;
        
        const label = f.label || f.key;
        const category = getCategoryForLabel(label);
        const rawValue = additionalData[f.key];
        const value = (rawValue === undefined || rawValue === null || rawValue === '') ? 'No especificado' : getMappedValue(f.key, rawValue);
        
        categories[category].push({ key: f.key, label, value });
        processedKeys.add(f.key);
      });
    });
  }

  const uploadedFiles = [];
  Object.entries(additionalData).forEach(([key, rawValue]) => {
    if (['total_amount', 'ticket_pricing_snapshot'].includes(key)) return; // Hide internal payment metadata from the profile.
    if (!processedKeys.has(key) && !standardKeys.has(key)) {
      const f = fieldConfigs[key] || {};
      const label = f.label || key.replace(/_/g, ' ');
      const category = getCategoryForLabel(label);
      const value = (rawValue === undefined || rawValue === null || rawValue === '') ? 'No especificado' : getMappedValue(key, rawValue);
      categories[category].push({ key, label, value });
    }
    
    // Check if it's a file for the Seguridad tab
    if (typeof rawValue === 'string' && (rawValue.startsWith('http://') || rawValue.startsWith('https://') || rawValue.startsWith('/uploads'))) {
      const label = fieldConfigs[key]?.label || key.replace(/_/g, ' ');
      uploadedFiles.push({ label, url: rawValue });
    } else if (typeof rawValue === 'object' && rawValue !== null && rawValue.url) {
      const label = fieldConfigs[key]?.label || key.replace(/_/g, ' ');
      uploadedFiles.push({ label, url: rawValue.url });
    }
  });

  const renderValue = (val) => {
    if (typeof val === 'string' && (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/uploads'))) {
      return <MediaPreview url={val} className="mt-2" />;
    }
    if (typeof val === 'boolean') {
      return val ? 'SÍ' : 'NO';
    }
    if (typeof val === 'object' && val !== null) {
      if (val.url) {
         return <MediaPreview url={val.url} className="mt-2" />;
      }
      if (Array.isArray(val)) {
         return val.join(', ');
      }
      return JSON.stringify(val);
    }
    return String(val);
  };

  const getSystemId = () => {
    if (displayRegistration.qr_code) {
      return displayRegistration.qr_code.split(':').pop().toUpperCase();
    }
    return displayRegistration.id?.substring(0, 8).toUpperCase() || 'N/A';
  };

  const createdDate = displayRegistration.created_at ? new Date(displayRegistration.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric', year: 'numeric' }) : 'N/A';
  const payStatusLabel = PAY_STATUS_LABELS[displayRegistration.payment_status] || displayRegistration.payment_status || 'DESCONOCIDO';
  const payStatusColor = PAY_STATUS_COLORS[displayRegistration.payment_status] || 'bg-surface-elevated text-text-secondary border-border';
  const qrInvalid = ['refunded', 'cancelled', 'charged_back', 'chargeback'].includes(displayRegistration.payment_status);
  const canRefund = ['admin', 'owner', 'superadmin'].includes(user?.accessScope);
  const canRequestRefund = canRefund
    && displayRegistration.payment_status === 'paid'
    && !displayRegistration.checked_in
    && String(displayRegistration.payment_provider || 'mercadopago').toLowerCase() === 'mercadopago'
    && Boolean(displayRegistration.provider_payment_id || displayRegistration.payment_id);

  const handleRefund = async () => {
    const reason = await confirm({
      title: 'Solicitar reembolso',
      description: 'Se solicitará un reembolso total a Mercado Pago. Esta acción no se puede deshacer.',
      prompt: true,
      promptLabel: 'Motivo del reembolso',
      promptPlaceholder: 'Mínimo 5 caracteres',
      promptRequired: true,
      promptMinLength: 5,
      promptMultiline: true,
      confirmLabel: 'Solicitar reembolso',
      confirmVariant: 'destructive',
    });
    if (reason === null) return;

    setRefundLoading(true);
    setRefundError('');
    try {
      await api.post(`/api/events/${event.id}/registrations/${registration.id}/refund`, {
        reason: reason.trim(),
        confirm: true,
      });
      onRefunded?.();
    } catch (error) {
      setRefundError(error?.response?.data?.error?.message || 'No se pudo solicitar el reembolso. La entrada no fue modificada.');
    } finally {
      setRefundLoading(false);
    }
  };

  const refreshCredentials = async () => {
    const profileId = registrationDetails?.participant_profile_id;
    if (!profileId) return;
    const response = await api.get(`/api/organization/participant-profiles/${profileId}/credentials`);
    setCredentials(response.data?.data?.credentials || []);
  };

  const handleCredentialIssue = async (reissue = false) => {
    const profileId = registrationDetails?.participant_profile_id;
    if (!profileId || credentialSaving) return;
    let reason;
    if (reissue) {
      const result = await confirm({
        title: 'Reemitir credencial',
        description: 'Se revocará el QR físico actual y se emitirá uno nuevo.',
        prompt: true,
        promptLabel: 'Motivo de la reemisión (opcional)',
        confirmLabel: 'Reemitir',
        confirmVariant: 'destructive',
      });
      if (result === null) return;
      reason = result.trim() || null;
    }
    setCredentialSaving(true);
    setCredentialsError('');
    setOneTimeQrPayload('');
    try {
      const endpoint = reissue
        ? `/api/organization/participant-profiles/${profileId}/credentials/reissue`
        : `/api/organization/participant-profiles/${profileId}/credentials`;
      const response = await api.post(endpoint, reissue ? { reason } : {});
      const data = response.data?.data || {};
      setOneTimeQrPayload(data.qrPayload || '');
      await refreshCredentials();
    } catch (error) {
      setCredentialsError(error?.response?.data?.error?.message || 'No pudimos emitir la credencial.');
    } finally {
      setCredentialSaving(false);
    }
  };

  const handleCredentialRevoke = async (credentialId) => {
    const result = await confirm({
      title: 'Revocar credencial',
      description: 'La credencial dejará de ser válida inmediatamente.',
      prompt: true,
      promptLabel: 'Motivo de revocación (opcional)',
      confirmLabel: 'Revocar credencial',
      confirmVariant: 'destructive',
    });
    if (result === null) return;
    const reason = result.trim() || null;
    setCredentialSaving(true);
    setCredentialsError('');
    setOneTimeQrPayload('');
    try {
      await api.post(`/api/organization/participant-credentials/${credentialId}/revoke`, { reason });
      await refreshCredentials();
    } catch (error) {
      setCredentialsError(error?.response?.data?.error?.message || 'No pudimos revocar la credencial.');
    } finally {
      setCredentialSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex justify-end p-0 sm:p-2">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div 
        role="dialog"
        aria-label={`Detalles de ${displayRegistration.full_name}`}
        aria-modal="true"
        className="relative flex h-dvh max-h-dvh w-full flex-col overflow-hidden border-l-2 border-[#00E887]/30 bg-background shadow-2xl animate-slide-left sm:my-2 sm:h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-1rem)] sm:max-w-[480px] sm:rounded-2xl md:max-w-[520px]"
      >
        
        {/* Header Fijo */}
        <div className="sticky top-0 z-10 flex shrink-0 flex-col border-b border-border-subtle/50 bg-background px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-full border border-brand-primary/30 flex items-center justify-center bg-brand-primary/10 shrink-0">
                <User className="text-brand-primary" size={24} />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-text-primary uppercase tracking-wide truncate">
                  {displayRegistration.full_name}
                </h2>
                <div className="flex items-center gap-2 mt-1">
                  <div className="text-xs text-text-muted font-mono tracking-widest uppercase">
                    ID: {getSystemId()}
                  </div>
                  <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border ${payStatusColor}`}>
                    {payStatusLabel}
                  </div>
                </div>
              </div>
            </div>

            <button 
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-surface hover:bg-white/5 flex items-center justify-center text-text-secondary transition-colors shrink-0"
              aria-label="Cerrar panel"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2 pl-16 text-xs text-text-secondary sm:pl-16">
            <span className="uppercase tracking-wider text-[10px] text-text-muted">Origen</span>
            <span className="rounded-full border border-border-subtle bg-surface px-2.5 py-1 font-medium text-text-secondary">
              {sourceLabel}
            </span>
            {qrInvalid && <span className="rounded-md bg-semantic-error/10 px-2.5 py-1 text-xs font-semibold text-danger">QR invalidado</span>}
          </div>

          {/* Tabs */}
          <div className="flex gap-6 mt-2">
            <button
              role="tab"
              aria-selected={activeTab === 'perfil'}
              onClick={() => setActiveTab('perfil')}
              className={`flex items-center gap-2 pb-3 px-1 text-xs font-bold tracking-widest uppercase transition-colors relative ${
                activeTab === 'perfil' ? 'text-brand-primary' : 'text-text-secondary hover:text-[#F4F6F5]'
              }`}
            >
              <User size={14} />
              Perfil
              {activeTab === 'perfil' && (
                <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-primary shadow-[0_0_8px_rgba(0,255,200,0.6)]" />
              )}
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'seguridad'}
              onClick={() => setActiveTab('seguridad')}
              className={`flex items-center gap-2 pb-3 px-1 text-xs font-bold tracking-widest uppercase transition-colors relative ${
                activeTab === 'seguridad' ? 'text-brand-primary' : 'text-text-secondary hover:text-[#F4F6F5]'
              }`}
            >
              <Shield size={14} />
              Seguridad / Pagos
              {activeTab === 'seguridad' && (
                <span className="absolute bottom-0 left-0 w-full h-[2px] bg-brand-primary shadow-[0_0_8px_rgba(0,255,200,0.6)]" />
              )}
            </button>
          </div>
        </div>

        {/* Content con Scroll */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-background p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] custom-scrollbar sm:p-6">
          
          {activeTab === 'perfil' && (
            <div className="space-y-8">
              {registrationDetails && !registrationDetails.checked_in && ['admin', 'owner'].includes(user?.role) && (
                <section className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/[.05] p-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Vincular perfil del participante</h3>
                    <p className="mt-1 text-xs text-text-secondary">Si esta persona ya tiene carnet, seleccioná su perfil existente antes del retiro del kit. Una corrección no borra perfiles ni historiales y se bloquea si ya hubo actividad.</p>
                  </div>
                  <label className="block text-xs font-semibold text-text-secondary" htmlFor="registration-profile-search">Buscar perfiles</label>
                  <input
                    id="registration-profile-search"
                    type="search"
                    value={profileSearch}
                    onChange={(event) => { setProfileSearch(event.target.value); setSelectedProfile(null); setProfileLinkError(''); }}
                    placeholder="Nombre, email o teléfono"
                    className="w-full rounded-lg border border-border-default bg-background px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-primary"
                  />
                  {profileSearch.trim().length > 0 && profileSearch.trim().length < 2 && <p className="text-xs text-text-muted">Escribe al menos 2 caracteres.</p>}
                  {profileSearchLoading && <p role="status" className="text-xs text-text-secondary">Buscando perfiles…</p>}
                  <div className="max-h-48 space-y-2 overflow-y-auto">
                    {profileCandidates.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        aria-pressed={selectedProfile?.id === candidate.id}
                        onClick={() => { setSelectedProfile(candidate); setProfileLinkError(''); }}
                        className={`block w-full rounded-lg border p-3 text-left ${selectedProfile?.id === candidate.id ? 'border-brand-primary bg-brand-primary/10' : 'border-border-default bg-background'}`}
                      >
                        <span className="block text-sm font-semibold text-text-primary">{candidate.full_name}</span>
                        <span className="mt-1 block text-xs text-text-secondary">{[maskEmail(candidate.email), maskPhone(candidate.phone)].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</span>
                      </button>
                    ))}
                    {!profileSearchLoading && profileSearch.trim().length >= 2 && profileCandidates.length === 0 && <p className="text-xs text-text-secondary">No se encontraron perfiles en esta organización. Primero debe resolverse o crearse por el flujo administrativo correspondiente.</p>}
                  </div>
                  {selectedProfile && (
                    <div className="space-y-3 rounded-lg border border-border-default bg-background p-3">
                      <p className="text-sm text-text-primary"><strong>Inscripción:</strong> {event?.name} · {registrationDetails.full_name || registration.id}</p>
                      <p className="text-sm text-text-primary"><strong>Perfil elegido:</strong> {selectedProfile.full_name}</p>
                      <p className="text-xs text-amber-200">Confirmá que el carnet y la inscripción pertenecen a la misma persona. Esta inscripción quedará asociada al perfil seleccionado.</p>
                      {registrationDetails.participant_profile_id && <label className="block text-xs text-text-secondary">Motivo de la corrección<input value={profileLinkReason} onChange={(event) => setProfileLinkReason(event.target.value)} minLength={5} maxLength={500} className="mt-1 w-full rounded border border-border bg-background p-2" /></label>}
                      <button type="button" onClick={handleLinkRegistrationProfile} disabled={profileLinkSaving} className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-bold text-black disabled:opacity-50">
                        {profileLinkSaving ? 'Vinculando…' : 'Confirmar vínculo'}
                      </button>
                    </div>
                  )}
                  {profileLinkError && <p role="alert" className="text-xs text-danger">{profileLinkError}</p>}
                </section>
              )}
              {registrationDetails?.participant_profile_id && ['admin', 'owner'].includes(user?.role) && (
                <section className="space-y-3 rounded-xl border border-brand-primary/25 bg-brand-primary/[.04] p-4">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">QR permanente de participante</h3>
                    <p className="mt-1 text-xs text-text-secondary">Identifica el perfil de esta organización; el acceso se valida contra la inscripción del evento.</p>
                  </div>
                  {credentialsLoading ? <p className="text-sm text-text-secondary">Cargando credenciales…</p> : credentials.filter((credential) => credential.credential_type === 'physical').map((credential) => (
                    <div key={credential.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background p-3 text-sm">
                      <div>
                        <div className="font-semibold text-text-primary">Credencial física · {credential.status === 'active' ? 'Activa' : 'Revocada'}</div>
                        <div className="text-xs text-text-secondary">Emitida {new Date(credential.issued_at).toLocaleDateString('es-AR')}</div>
                      </div>
                      {credential.status === 'active' && <div className="flex gap-2">
                        <button type="button" className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-text-primary disabled:opacity-50" disabled={credentialSaving} onClick={() => handleCredentialIssue(true)}>Reemitir</button>
                        <button type="button" className="rounded-md border border-semantic-error/40 px-3 py-1.5 text-xs font-semibold text-danger disabled:opacity-50" disabled={credentialSaving} onClick={() => handleCredentialRevoke(credential.id)}>Revocar</button>
                      </div>}
                    </div>
                  ))}
                  {!credentialsLoading && !credentials.some((credential) => credential.credential_type === 'physical' && credential.status === 'active') && (
                    <button type="button" className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-bold text-black disabled:opacity-50" disabled={credentialSaving} onClick={() => handleCredentialIssue(false)}>
                      {credentialSaving ? 'Emitiendo…' : 'Emitir QR permanente'}
                    </button>
                  )}
                  {oneTimeQrPayload && <div className="rounded-lg border border-border bg-white p-4 text-center">
                    <QRCodeSVG value={oneTimeQrPayload} size={180} className="mx-auto" />
                    <p className="mt-3 text-xs font-semibold text-gray-800">Guardá o imprimí este QR ahora. No se volverá a mostrar.</p>
                  </div>}
                  {credentialsError && <p role="alert" className="text-sm text-danger">{credentialsError}</p>}
                </section>
              )}
              {/* Identidad y Registro */}
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                  <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                  Identidad y Registro
                </h3>
                <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="col-span-1 sm:col-span-2">
                      <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">Nombre Completo</div>
                      <div className="text-text-primary text-sm font-medium">{displayRegistration.full_name}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">Documento / DNI</div>
                      <div className="text-text-primary text-sm font-medium">
                        {documentNumber
                          ? (isHighLevelAdmin ? documentNumber : maskDNI(documentNumber))
                          : 'No especificado'}
                      </div>
                    </div>
                    {categories.IDENTIDAD_Y_REGISTRO.map(item => (
                      <div key={item.key} className={String(item.value).length > 30 ? 'col-span-1 sm:col-span-2' : ''}>
                        <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">{item.label}</div>
                        <div className="text-text-primary text-sm font-medium">
                           {(!isHighLevelAdmin && String(item.label).toLowerCase().includes('dni')) 
                              ? maskDNI(renderValue(item.value)) 
                              : renderValue(item.value)}
                        </div>
                      </div>
                    ))}
                    <div className="col-span-1 sm:col-span-2">
                      <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">Email de Contacto</div>
                      <div className="text-text-primary text-sm font-medium">
                        {isHighLevelAdmin ? displayRegistration.email : maskEmail(displayRegistration.email)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">Fecha de Alta</div>
                      <div className="text-text-primary text-sm font-medium">{createdDate}</div>
                    </div>
                    {displayRegistration.approved_by_name && (
                      <div className="col-span-1 sm:col-span-2 border-t border-border-default/30 pt-3 mt-1">
                        <div className="flex items-center gap-1.5 text-text-muted mb-1">
                          <Shield size={12} className="text-brand-primary" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Aprobación Manual</span>
                        </div>
                        <div className="text-text-primary text-sm font-medium flex items-center justify-between">
                          <span>{displayRegistration.approved_by_name}</span>
                          <span className="text-xs text-text-secondary">
                            {new Date(displayRegistration.approved_at).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute:'2-digit' })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Contacto y Ubicacion */}
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                  <span className="w-1 h-4 bg-brand-secondary rounded-full shadow-[0_0_5px_rgba(0,190,255,0.6)]"></span>
                  Contacto y Ubicación
                </h3>
                <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">Teléfono / Celular</div>
                      <div className="text-text-primary text-sm font-medium">{displayRegistration.phone || 'N/A'}</div>
                    </div>
                    {categories.CONTACTO_Y_UBICACION.map(item => (
                      <div key={item.key} className={String(item.value).length > 30 ? 'col-span-1 sm:col-span-2' : ''}>
                        <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">{item.label}</div>
                        <div className="text-text-primary text-sm font-medium">{renderValue(item.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Logística y Peregrinación */}
              {categories.LOGISTICA_Y_PEREGRINACION.length > 0 && (
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-green-500 rounded-full shadow-[0_0_5px_rgba(34,197,94,0.6)]"></span>
                    Logística y Peregrinación
                  </h3>
                  <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {categories.LOGISTICA_Y_PEREGRINACION.map(item => (
                        <div key={item.key} className={String(item.value).length > 30 || categories.LOGISTICA_Y_PEREGRINACION.length === 1 ? 'col-span-1 sm:col-span-2' : ''}>
                          <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">{item.label}</div>
                          <div className="text-text-primary text-sm font-medium">{renderValue(item.value)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Protocolo de Salud y Emergencias */}
              {categories.SALUD_Y_EMERGENCIAS.length > 0 && (
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-danger rounded-full shadow-[0_0_5px_rgba(255,85,85,0.6)]"></span>
                    Protocolo de Salud y Emergencias
                  </h3>
                  <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm border-l-2 border-l-semantic-error/50">
                    <div className="grid grid-cols-1 gap-4">
                      {categories.SALUD_Y_EMERGENCIAS.map(item => {
                        // Resaltar en rojo solo si el valor no es vacío/no especificado o "ninguna"
                        const valLower = String(item.value).toLowerCase();
                        const isCritical = valLower !== 'no especificado' && valLower !== 'ninguna' && valLower !== 'no' && valLower !== 'ninguno';
                        
                        return (
                          <div key={item.key} className="col-span-1">
                            <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">{item.label}</div>
                            <div className={`text-sm font-medium ${isCritical ? 'text-danger' : 'text-text-primary'}`}>
                              {renderValue(item.value)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Información Complementaria */}
              {categories.INFORMACION_COMPLEMENTARIA.length > 0 && (
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                    Información Complementaria
                  </h3>
                  <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                    <div className="grid grid-cols-1 gap-4">
                      {categories.INFORMACION_COMPLEMENTARIA.map(item => (
                        <div key={item.key}>
                          <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-1">{item.label}</div>
                          <div className="text-text-primary text-sm font-medium">{renderValue(item.value)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'seguridad' && (
            <div className="space-y-6">
              {Number(event?.price) > 0 && uploadedFiles.length > 0 && (
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                    <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                    Comprobantes Subidos
                  </h3>
                  <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                    {uploadedFiles.map((file, i) => (
                      <div key={i} className="mb-4 last:mb-0">
                        <div className="text-[10px] text-text-secondary font-bold uppercase tracking-wider mb-2">{file.label}</div>
                        <MediaPreview url={file.url} alt={file.label} className="max-w-sm rounded-lg overflow-hidden border border-border-default/30" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {canRequestRefund && (
                <div className="rounded-xl border border-semantic-error/20 bg-semantic-error/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">Reembolso total</p>
                      <p className="mt-1 text-xs text-text-secondary">Solicita la devolución al proveedor y luego invalida el QR.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefund}
                      disabled={refundLoading}
                      className="rounded-lg border border-semantic-error/30 bg-semantic-error/10 px-3 py-2 text-xs font-semibold text-danger hover:bg-semantic-error/20 disabled:opacity-50"
                    >
                      {refundLoading ? 'Procesando…' : 'Solicitar reembolso'}
                    </button>
                  </div>
                  {refundError && <p role="alert" className="mt-3 text-sm text-danger">{refundError}</p>}
                </div>
              )}

              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
                  <span className="w-1 h-4 bg-brand-primary rounded-full shadow-[0_0_5px_rgba(0,255,200,0.6)]"></span>
                  Actividad de la entrada
                </h3>
                <div className="bg-surface border border-border-default/50 rounded-xl p-4 shadow-sm">
                  {auditLoading && <p className="text-sm text-text-muted">Cargando actividad…</p>}
                  {!auditLoading && auditError && (
                    <p role="alert" className="text-sm text-danger">{auditError}</p>
                  )}
                  {!auditLoading && !auditError && timeline.length === 0 && (
                    <p className="text-sm text-text-muted">No hay actividad adicional disponible.</p>
                  )}
                  {!auditLoading && timeline.length > 0 && (
                    <ol className="space-y-4">
                      {timeline.map((item) => (
                        <li key={item.id} className="flex gap-3">
                          <CheckCircle size={16} className="mt-0.5 shrink-0 text-brand-primary" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-text-primary">{item.label}</p>
                            {item.details?.from && item.details?.to && (
                              <p className="text-xs text-text-secondary">
                                {item.details.from} → {item.details.to}
                              </p>
                            )}
                            {item.details?.reason && (
                              <p className="mt-1 text-xs text-text-secondary">
                                Motivo: {item.details.reason}
                              </p>
                            )}
                            <p className="text-xs text-text-muted">
                              {formatTimelineDate(item.timestamp)}
                              {item.actor ? ` · ${item.actor}` : ''}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
});

export default RegistrationDetailsModal;

