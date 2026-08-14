import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import 'react-quill-new/dist/quill.snow.css';
import {
  ArrowRight,
  ArrowLeft,
  BadgeDollarSign,
  CalendarDays,
  CheckCircle2,
  Loader2,
  MapPin,
  Sparkles,
  Ticket,
  Users,
  AlertCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import api from '../services/api';
import DOMPurify from 'dompurify';
import RegistrationField from '../components/forms/RegistrationField';
import {
  buildInitialRegistrationValues,
  buildRegistrationFormValidationSchema,
  normalizeSectionedSchema,
  splitRegistrationPayload,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  getAllInputFields,
  calculateTotal,
} from '../utils/registrationFormSchema';
import { useApi } from '../hooks/useApi';
import { PageLoader } from '../components/ui/PageLoader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SEO } from '../components/ui/SEO';
import { BrandLogo } from '../components/ui/BrandLogo';
const logo = '/identifikte-isotipo.svg';
import LegalModal from '../components/legal/LegalModal';

const formatMoney = (value, currency = 'ARS') => {
  const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
  return new Intl.NumberFormat(locales[currency] || 'es-AR', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 0
  }).format(Number(value || 0));
};

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
});

const formatLocation = (location) => {
  if (!location) return 'Ubicacion a confirmar';
  if (typeof location === 'string') return location;
  if (typeof location !== 'object') return 'Ubicacion a confirmar';

  const parts = [location.address, location.city, location.state, location.country].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return location.name || 'Ubicacion a confirmar';
};

const formatDateRange = (startDate, endDate) => {
  if (!startDate) return 'Fecha a confirmar';

  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : null;

  if (Number.isNaN(start.getTime())) return 'Fecha a confirmar';
  if (!end || Number.isNaN(end.getTime())) return dateFormatter.format(start);

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (sameDay) {
    return `${dateFormatter.format(start)} · ${timeFormatter.format(start)} a ${timeFormatter.format(end)}`;
  }

  return `${dateFormatter.format(start)} · ${timeFormatter.format(start)} - ${dateFormatter.format(end)} · ${timeFormatter.format(end)}`;
};

const createEmptyFieldErrors = (fields) =>
  fields.reduce((acc, field) => {
    acc[field.key] = '';
    return acc;
  }, {});

const mapIssuesToFieldErrors = (fields, issues = []) =>
  issues.reduce((acc, issue) => {
    const pathArray = Array.isArray(issue.path) ? issue.path : (typeof issue.path === 'string' ? issue.path.split('.') : []);
    const field = pathArray[pathArray.length - 1]; // Use the last segment, e.g. additional_data.phone -> phone
    if (field && field in acc && !acc[field]) {
      acc[field] = issue.message;
    }
    return acc;
  }, createEmptyFieldErrors(fields));

export default function PublicEventPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  
  const [loadingTextIndex, setLoadingTextIndex] = useState(0);
  const loadingTexts = ["Conectando con el banco...", "Asegurando tu cupo...", "Generando entrada oficial..."];
  
  const fetchEventApi = useCallback(() => api.get(`/api/public/events/${slug}`), [slug]);
  const { data: eventResponse, loading, error, execute: fetchEvent } = useApi(fetchEventApi, true);
  const event = eventResponse?.data?.data?.event;
  const consumedOptions = eventResponse?.data?.data?.consumedOptions || {};
  const settings = event?.settings;

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  
  const [formData, setFormData] = useState(() => {
    try {
      const saved = localStorage.getItem(`identifikte_draft_${slug}`);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {};
  });

  useEffect(() => {
    if (Object.keys(formData).length > 0) {
      localStorage.setItem(`identifikte_draft_${slug}`, JSON.stringify(formData));
    }
  }, [formData, slug]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [sectionHistory, setSectionHistory] = useState([]);

  const [emailExists, setEmailExists] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  
  const [paymentStatus, setPaymentStatus] = useState(null);
  const [pollingCount, setPollingCount] = useState(0);
  const [registrationId, setRegistrationId] = useState(null);
  const [rawMpStatus, setRawMpStatus] = useState(null);
  
  const [countdown, setCountdown] = useState(null);
  const [legalModal, setLegalModal] = useState({ isOpen: false, tab: 'terms' });
  
  const [couponCode, setCouponCode] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  
  // FIX: use ref to prevent stale closure race condition in polling
  const intervalRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('status');
    const extRef = params.get('external_reference');

    if (extRef && status) {
      setRawMpStatus(status);
      if (status === 'rejected' || status === 'null' || status === 'cancelled' || status === 'charged_back' || status === 'refunded') {
        const errorMessages = {
          rejected: 'Tu pago fue rechazado. Intenta con otro medio de pago.',
          cancelled: 'El pago fue cancelado o expiró el tiempo.',
          refunded: 'El pago fue devuelto. La inscripción ha sido anulada.',
          charged_back: 'El pago fue contra-cargado. La inscripción ha sido anulada.',
          null: 'Mercado Pago no pudo procesar tu pago. Intenta nuevamente.',
        };
        setFormError(errorMessages[status] || errorMessages.rejected);
        setPaymentStatus('rejected');
      } else {
        setRegistrationId(extRef);
        setPaymentStatus('verifying');
      }
      
      // Limpiar URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (paymentStatus === 'verifying') {
      const timer = setInterval(() => {
        setLoadingTextIndex(prev => (prev + 1) % loadingTexts.length);
      }, 2500);
      return () => clearInterval(timer);
    }
  }, [paymentStatus]);

  useEffect(() => {
    let intervalId;

    if (paymentStatus === 'verifying' && registrationId) {
      // FIX: guard with ref to avoid duplicate intervals and stale closures
      if (intervalRef.current) clearInterval(intervalRef.current);
      let count = 0;

      const checkStatus = async () => {
        try {
          const res = await api.get(`/api/public/registrations/${registrationId}/status`);
          const status = res.data?.data?.payment_status;
          const mp_status = res.data?.data?.mp_status;
          if (mp_status) setRawMpStatus(mp_status);

          if (status === 'paid' || mp_status === 'approved') {
            setSuccessMessage('¡Pago exitoso! Tu inscripción ha sido confirmada.');
            setPaymentStatus('approved');
            clearInterval(intervalRef.current);
          } else if (status === 'failed' || status === 'refunded' || ['rejected', 'cancelled', 'refunded', 'charged_back'].includes(mp_status)) {
            const errorMessages = {
              rejected: 'El pago fue rechazado. Intenta con otro medio de pago.',
              cancelled: 'El pago fue cancelado. Vuelve a intentar.',
              refunded: 'El pago fue reembolsado. Tu inscripción fue anulada.',
              charged_back: 'El pago fue contra-cargado.',
            };
            setFormError(errorMessages[mp_status] || 'El pago falló o fue cancelado.');
            setPaymentStatus('rejected');
            clearInterval(intervalRef.current);
          } else {
            count += 1;
            if (count >= 10) { // Timeout after ~30s
              clearInterval(intervalRef.current);
              const isProcess = mp_status === 'in_process' || mp_status === 'authorized';
              setSuccessMessage(isProcess 
                ? 'Estamos procesando tu pago. Puede demorar unos minutos.' 
                : 'Tu pago está pendiente. Es normal si elegiste pagar en efectivo.');
              setPaymentStatus('pending');
            }
          }
        } catch (err) {
          console.error('Error polling status', err);
        }
      };

      checkStatus(); // trigger immediately
      intervalRef.current = setInterval(checkStatus, 3000);
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [paymentStatus, registrationId]);

  useEffect(() => {
    const email = formData?.email;
    if (!email || !email.includes('@')) {
      setEmailExists(false);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setCheckingEmail(true);
      try {
        const res = await api.get(`/api/public/attendees/check-email?email=${encodeURIComponent(email)}`);
        setEmailExists(res.data?.data?.exists || false);
      } catch (err) {
        console.error('Error checking email', err);
      } finally {
        setCheckingEmail(false);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [formData?.email]);

  const topRef = useRef(null);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  const baseSchema = useMemo(() => {
    if (!event?.registrationFormSchema) return null;
    return normalizeSectionedSchema(event.registrationFormSchema);
  }, [event?.registrationFormSchema]);

  const requiresPassword = useMemo(() => {
    if (!baseSchema) return false;
    return baseSchema.sections.some(s => s.fields.some(f => f.key === 'password' || f.type === 'password'));
  }, [baseSchema]);

  const schema = useMemo(() => {
    if (!baseSchema) return null;
    if (!emailExists) return baseSchema;
    
    // Clone and remove password field if email exists
    const newSchema = JSON.parse(JSON.stringify(baseSchema));
    newSchema.sections = newSchema.sections.map(section => ({
      ...section,
      fields: section.fields.filter(f => f.key !== 'password')
    }));
    return newSchema;
  }, [baseSchema, emailExists]);

  const allInputFields = useMemo(() => {
    if (!schema) return [];
    return getAllInputFields(schema);
  }, [schema]);

  const zSchema = useMemo(() => {
    if (!schema) return null;
    return buildRegistrationFormValidationSchema(schema);
  }, [schema]);

  useEffect(() => {
    if (schema) {
      setFormData(prev => ({ ...buildInitialRegistrationValues(schema), ...prev }));
      setFieldErrors(prev => ({ ...createEmptyFieldErrors(allInputFields), ...prev }));
    }
  }, [schema, allInputFields]);

  const handleFieldChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
    setFormError('');
  };

  const scrollToTop = () => {
    if (topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const submitFinal = async (validatedData) => {
    setSubmitting(true);
    setFormError('');
    try {
      const payload = splitRegistrationPayload(schema, validatedData);
      if (appliedCoupon) {
        payload.coupon_code = appliedCoupon.code;
      }
      
      // We must serialize additional_data and upload any files first
      for (const [key, value] of Object.entries(payload.additional_data)) {
        if (value instanceof File) {
          const fileData = new FormData();
          fileData.append('file', value);
          
          try {
            const uploadRes = await api.post(`/api/public/events/${event.slug}/upload`, fileData, {
              headers: {
                'Content-Type': 'multipart/form-data',
              },
            });
            payload.additional_data[key] = uploadRes.data.data.url;
          } catch (uploadErr) {
            throw new Error(`Error al subir el archivo para ${key}`);
          }
        }
      }

      const { data } = await api.post(`/api/public/events/${event.slug}/registrations`, payload);
      
      const checkoutUrl = data?.data?.checkout_url || data?.data?.checkout?.checkoutUrl;
      
      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return; // Mantenemos el loader y redirigimos
      }
      
      setPaymentStatus(data?.data?.payment_status || 'paid');
      setSuccessMessage(data?.data?.message || '¡Tu inscripción ha sido confirmada!');
      scrollToTop();
      setSubmitting(false);
      localStorage.removeItem(`identifikte_draft_${slug}`);
    } catch (err) {
      setSubmitting(false);
      if (err.response?.data?.error?.details && Array.isArray(err.response.data.error.details)) {
        setFieldErrors(mapIssuesToFieldErrors(allInputFields, err.response.data.error.details));
        setFormError('Por favor revisa los campos en rojo.');
      } else {
        setFormError(err.response?.data?.error?.message || err.message || 'Ocurrió un error al procesar tu inscripción.');
      }
      scrollToTop();
    }
  };

  const handleNext = async (e) => {
    e.preventDefault();
    setFormError('');

    // First validate the ENTIRE form to see if fields in CURRENT section are valid
    const parseResult = zSchema.safeParse(formData);

    const currentSection = schema.sections[currentSectionIndex];
    
    if (!parseResult.success) {
      const allErrors = mapIssuesToFieldErrors(allInputFields, parseResult.error.issues);
      
      // Filter errors to only show those that belong to the current section AND are visible
      const currentSectionKeys = currentSection.fields
        .filter(f => evaluateFieldLogic(f.logic, formData))
        .map(f => f.key);
      
      let hasCurrentSectionError = false;
      const filteredErrors = { ...fieldErrors };
      
      for (const key of currentSectionKeys) {
        if (allErrors[key]) {
          filteredErrors[key] = allErrors[key];
          hasCurrentSectionError = true;
        }
      }

      if (hasCurrentSectionError) {
        setFieldErrors(filteredErrors);
        setFormError('Por favor completa todos los campos requeridos en esta sección.');
        scrollToTop();
        return;
      }
    }

    // Determine next navigation step
    const nextNav = evaluateSectionNavigation(currentSection.navigation, formData);

    if (nextNav === 'submit') {
      if (parseResult.success) {
        await submitFinal(parseResult.data);
      } else {
        // Find first section with error
        setFieldErrors(mapIssuesToFieldErrors(allInputFields, parseResult.error.issues));
        setFormError('Hay errores en otras secciones del formulario que deben corregirse.');
        scrollToTop();
      }
    } else {
      let nextIndex = currentSectionIndex + 1;
      if (nextNav !== 'next') {
        const targetIdx = schema.sections.findIndex(s => s.id === nextNav);
        if (targetIdx !== -1) nextIndex = targetIdx;
      }
      
      setSectionHistory(prev => [...prev, currentSectionIndex]);
      setCurrentSectionIndex(nextIndex);
      scrollToTop();
    }
  };

  const handleBack = () => {
    if (sectionHistory.length > 0) {
      const prevHistory = [...sectionHistory];
      const prevIndex = prevHistory.pop();
      setSectionHistory(prevHistory);
      setCurrentSectionIndex(prevIndex);
      scrollToTop();
    }
  };

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponCode) return;
    setValidatingCoupon(true);
    setCouponError('');
    try {
      const { data } = await api.post(`/api/public/events/${slug}/validate-coupon`, { code: couponCode });
      setAppliedCoupon(data.data);
      setCouponError('');
    } catch (err) {
      setCouponError(err.response?.data?.error?.message || 'Cupón inválido');
      setAppliedCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };
  
  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponError('');
  };

  const currentSection = schema?.sections?.[currentSectionIndex];

  const groupedFields = useMemo(() => {
    if (!currentSection || !currentSection.fields) return [];
    
    const emergencyKeys = ['emergency_contact_name', 'emergency_contact_phone'];
    const medicalKeys = ['medical_allergies', 'medical_medication', 'medical_condition'];
    
    const emergencyGroup = { isGroup: true, title: 'CONTACTO DE EMERGENCIA', key: 'emergency_group', fields: [] };
    const medicalGroup = { isGroup: true, title: 'INFORMACIÓN MÉDICA', key: 'medical_group', fields: [] };
    
    currentSection.fields.forEach(field => {
      if (emergencyKeys.includes(field.key)) {
        emergencyGroup.fields.push(field);
      } else if (medicalKeys.includes(field.key)) {
        medicalGroup.fields.push(field);
      }
    });
    
    let finalFields = [];
    let emergencyAdded = false;
    let medicalAdded = false;
    
    currentSection.fields.forEach(field => {
      if (emergencyKeys.includes(field.key)) {
        if (!emergencyAdded) {
          finalFields.push(emergencyGroup);
          emergencyAdded = true;
        }
      } else if (medicalKeys.includes(field.key)) {
        if (!medicalAdded) {
          finalFields.push(medicalGroup);
          medicalAdded = true;
        }
      } else {
        finalFields.push(field);
      }
    });
    
    return finalFields;
  }, [currentSection]);

  const hasPaymentTotalField = useMemo(() => {
    return schema?.sections?.some(s => s.fields?.some(f => f.type === 'payment_total')) || false;
  }, [schema]);

  if (loading) {
    return <PageLoader text="Cargando información del evento..." />;
  }

  if (error || !event || !schema) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-surface-overlay p-8 text-center">
        <AlertCircle size={48} className="text-semantic-error" />
        <h1 className="text-3xl font-bold text-text-primary mb-0">Ups, algo salió mal</h1>
        <p className="text-lg text-text-secondary">{error || 'El evento no existe o no está disponible.'}</p>
        <Button onClick={() => navigate('/')}>Volver al inicio</Button>
      </div>
    );
  }

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  const getFullLogoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('/')) {
      return `${API_URL}${url}`;
    }
    return url;
  };

  const { name: title, description, startDate, endDate, location, capacity, availableSpots, coverUrl, status } = event;
  // Use availableSpots for rendering remaining places
  const displayCapacity = availableSpots !== undefined ? availableSpots : capacity;
  const isSoldOut = capacity !== null && displayCapacity <= 0;
  const isDraft = status === 'draft';
  
  const isLastStep = currentSection ? evaluateSectionNavigation(currentSection.navigation, formData) === 'submit' : false;
  
  const basePrice = Number(event.price || 0);
  const calculatedAdditions = calculateTotal(schema, formData);
  const totalAmount = basePrice + calculatedAdditions;
  
  let finalAmount = totalAmount;
  if (appliedCoupon && totalAmount > 0) {
    if (appliedCoupon.discount_type === 'percentage') {
      finalAmount = totalAmount - (totalAmount * (appliedCoupon.discount_value / 100));
    } else {
      finalAmount = totalAmount - appliedCoupon.discount_value;
    }
    if (finalAmount < 0) finalAmount = 0;
  }

  const manualPayment = event?.settings?.payment_methods?.manual;
  const showManualPayment = manualPayment?.enabled;
  const paymentInstructions = showManualPayment 
    ? `🏦 DATOS BANCARIOS\nAlias: ${manualPayment.alias || '-'}\nCBU/CVU: ${manualPayment.cbu || '-'}\nTitular: ${manualPayment.owner || '-'}\n${manualPayment.instructions ? `\n📌 INSTRUCCIONES ADICIONALES:\n${manualPayment.instructions}` : ''}`
    : schema.paymentInfo;

  const showSchemaHeader = schema.title && schema.title.toLowerCase() !== 'formulario de inscripcion' && !schema.description?.includes('Datos requeridos');
  const isDefaultSectionTitle = currentSection?.title ? /^Secci[oó]n \d+$/i.test(currentSection.title.trim()) : false;
  const showSectionHeader = currentSection?.title && currentSection.title.toLowerCase() !== 'formulario de inscripcion' && !isDefaultSectionTitle;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-text-primary page-transition-enter" data-theme="dark" ref={topRef}>
      {event && (
        <SEO 
          title={title}
          description={description}
          image={coverUrl || getFullLogoUrl(settings?.logo_url)}
          url={window.location.href}
          favicon={getFullLogoUrl(settings?.logo_url)}
          eventData={event}
        />
      )}
      <header className="absolute top-0 w-full z-50">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-center gap-2">
          <img src={logo} alt="IDENTIFIKTE logo" className="w-6 h-6 opacity-80" />
          <BrandLogo className="opacity-80" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-16 sm:py-24 relative z-10">
        <div className="flex flex-col items-center mb-12 text-center">
          {event?.organization?.branding?.logo_url && (
            <div className="flex flex-col items-center mb-8">
              <div className="relative mb-6">
                <div className="absolute inset-0 rounded-full blur-xl bg-[#22c55e]/20"></div>
                <img src={getFullLogoUrl(event.organization.branding.logo_url)} alt="Logo de la organización" className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full object-contain shadow-2xl border border-[#22c55e]/30 bg-[#111] p-2" />
              </div>
              <h2 className="text-2xl font-black tracking-widest uppercase text-[#22c55e]">{event.organization.name}</h2>
            </div>
          )}
          
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight uppercase text-[#22c55e] mb-6">{title}</h1>
          
          <div className="flex flex-col gap-3 text-text-secondary items-center justify-center text-sm sm:text-base font-medium mb-10">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-[#22c55e]/70" />
              <span>{capacity === null ? 'Participación libre' : displayCapacity === 0 ? 'Sin lugares disponibles' : `${displayCapacity} lugares disponibles`}</span>
            </div>
          </div>
          
          {description && <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-2xl mx-auto mb-10">{description}</p>}
        </div>

        <div id="registro" className="w-full">
          {(() => {
            if (paymentStatus === 'verifying') {
              return (
                <div className="flex flex-col items-center text-center py-16 px-6 bg-surface-elevated rounded-[2.5rem] border border-brand-primary/20 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-500">
                  {/* Background Pulse Effect */}
                  <div className="absolute inset-0 bg-brand-primary/5 animate-pulse rounded-[2.5rem]"></div>
                  
                  {/* Icon Container with multiple rings */}
                  <div className="relative mb-8 mt-4">
                    <div className="absolute inset-0 bg-brand-primary/20 rounded-full blur-2xl animate-pulse"></div>
                    <div className="absolute inset-0 border-[3px] border-brand-primary/30 rounded-full animate-[spin_3s_linear_infinite]"></div>
                    <div className="absolute inset-0 border-[3px] border-brand-primary/10 rounded-full animate-[spin_4s_linear_infinite_reverse] scale-110"></div>
                    
                    <div className="relative w-24 h-24 bg-surface-overlay rounded-full flex items-center justify-center border-2 border-brand-primary shadow-[0_0_30px_rgba(34,197,94,0.3)] z-10">
                      <RefreshCw size={40} className="text-brand-primary animate-spin" />
                    </div>
                  </div>

                  <h2 className="text-3xl sm:text-4xl font-black text-text-primary mb-4 tracking-tight relative z-10">
                    Procesando pago...
                  </h2>
                  
                  <div className="flex flex-col gap-2 mb-8 relative z-10 min-h-[4rem] items-center">
                    <p className="text-xl font-medium text-text-secondary animate-pulse transition-opacity duration-300">
                      {loadingTexts[loadingTextIndex]}
                    </p>
                    <p className="text-base text-text-tertiary">Esto puede tardar unos segundos.</p>
                  </div>
                  
                  <div className="flex items-center gap-3 px-6 py-4 rounded-2xl bg-semantic-warning/10 border border-semantic-warning/20 text-semantic-warning-dark font-bold relative z-10">
                    <ShieldCheck size={24} className="text-semantic-warning" />
                    <span>No cierres esta pantalla.</span>
                  </div>
                  
                  {/* Secure connection indicator at bottom */}
                  <div className="mt-8 flex items-center gap-2 text-xs font-mono text-text-tertiary uppercase tracking-widest relative z-10">
                    <span className="w-2 h-2 rounded-full bg-semantic-success animate-pulse"></span>
                    Conexión segura 256-bit
                  </div>
                </div>
              );
            }

            if (successMessage && paymentStatus !== 'rejected') {
              const s = rawMpStatus || paymentStatus;
              
              let config = {
                title: '¡Inscripción Exitosa!',
                message: successMessage,
                icon: <CheckCircle2 size={64} className="text-semantic-success mb-6" />,
                alertClass: 'bg-semantic-success/10 border-semantic-success/30 text-semantic-success',
                alertText: 'Te enviamos un correo con los detalles de tu entrada.',
                showWallet: true
              };

              if (s === 'pending') {
                const orgName = event?.organization?.name || 'la organización';
                const contactEmail = event?.organization?.email_settings?.sender_email || event?.settings?.email_sender || 'la organización';
                
                config = {
                  title: 'Pago Pendiente / En Revisión',
                  message: `Tu pago está pendiente. En cuanto el staff de ${orgName} lo confirme te llegará automáticamente tu QR al correo.`,
                  icon: <Clock size={64} className="text-semantic-warning mb-6" />,
                  alertClass: 'bg-semantic-warning/10 border-semantic-warning/30 text-semantic-warning-dark',
                  alertText: `Si tienes alguna duda escríbenos a ${contactEmail}`,
                  showWallet: false
                };
              } else if (s === 'in_process' || s === 'authorized') {
                config = {
                  title: 'Pago en Proceso',
                  message: 'Estamos procesando tu pago. Puede demorar unos minutos.',
                  icon: <Loader2 size={64} className="animate-spin text-brand-primary mb-6" />,
                  alertClass: 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary',
                  alertText: 'Te enviaremos tu entrada por correo una vez finalizado.',
                  showWallet: false
                };
              }

              return (
                <div className="flex flex-col items-center text-center py-10 px-4 bg-surface-elevated rounded-3xl border border-border-default shadow-xl animate-in fade-in zoom-in duration-300">
                  {config.icon}
                  <h2 className="text-3xl font-bold text-text-primary mb-3">{config.title}</h2>
                  <p className="text-lg text-text-secondary mb-8">{config.message}</p>
                  
                  <div className={`flex items-center gap-3 px-6 py-4 rounded-xl font-semibold border ${config.alertClass}`}>
                    <Ticket size={24} />
                    <span>{config.alertText}</span>
                  </div>

                  {config.showWallet && requiresPassword && (
                    <div className="mt-8">
                      <a 
                        href={import.meta.env.VITE_ATTENDEE_APP_URL || 'http://localhost:5173'}
                        className="inline-flex items-center gap-2 bg-brand-primary text-[#0a0a0a] px-8 py-3.5 rounded-2xl font-black text-lg hover:bg-brand-secondary transition-colors"
                      >
                        Abrir Mis Entradas
                        <ArrowRight size={20} />
                      </a>
                    </div>
                  )}
                </div>
              );
            }

            if (isSoldOut) {
              return (
                <div className="text-center py-12 px-4 bg-surface-elevated rounded-3xl border border-border-default shadow-xl">
                  <div className="inline-flex items-center px-4 py-1.5 bg-semantic-error/10 text-semantic-error font-extrabold text-sm uppercase tracking-wide rounded-full mb-6">
                    Agotado
                  </div>
                  <h2 className="text-2xl font-bold text-text-primary mb-3">Lo sentimos, las entradas están agotadas</h2>
                  <p className="text-lg text-text-secondary">No quedan lugares disponibles para este evento en este momento.</p>
                </div>
              );
            }

            return (
            <div className="bg-[#050505] rounded-3xl p-6 sm:p-10 border border-[#222] shadow-xl">
              {(showSchemaHeader || (schema.description && !schema.description?.includes('Datos requeridos'))) && (
                <div className="mb-8 pb-6 border-b border-[#222]">
                  {showSchemaHeader && <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary text-center mb-4">{schema.title}</h2>}
                  {schema.description && !schema.description?.includes('Datos requeridos') && (
                    <div className="prose prose-invert prose-sm md:prose-base mx-auto text-text-secondary ql-render [&_*]:!bg-transparent [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside"
                      // P0 SECURITY FIX: sanitize Quill HTML before render to prevent XSS, and replace nbsp to prevent word cuts
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((schema.description || '').replace(/&nbsp;|\u00A0/g, ' ')) }}
                    />
                  )}
                </div>
              )}

              {isDraft && (
                <div className="flex items-start gap-3 p-4 mb-6 bg-semantic-warning/10 border border-semantic-warning/30 text-semantic-warning-dark rounded-xl text-sm font-medium">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>Este evento se encuentra en modo borrador. Las inscripciones están deshabilitadas. Para publicarlo, cambia su estado a "Activo" en la configuración.</span>
                </div>
              )}



              {schema.sections.length > 1 && (
                <div className="flex justify-center mb-6">
                  <div className="inline-flex items-center bg-brand-primary/10 text-brand-primary font-bold text-sm px-4 py-1.5 rounded-full uppercase tracking-wider">
                    Paso {sectionHistory.length + 1}
                  </div>
                </div>
              )}

              {formError && (
                <div className="flex items-start gap-3 p-4 mb-6 bg-semantic-error/10 border border-semantic-error/30 text-semantic-error rounded-xl text-sm font-medium">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleNext}>
                {showSectionHeader && currentSection.title && <h3 className="text-xl font-bold text-text-primary text-center mb-4">{currentSection.title}</h3>}
                {currentSection.description && (
                  <div className="prose prose-invert prose-sm md:prose-base mx-auto mb-8 text-text-secondary ql-render [&_*]:!bg-transparent [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside"
                    // P0 SECURITY FIX: sanitize Quill HTML before render to prevent XSS, and replace nbsp to prevent word cuts
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((currentSection.description || '').replace(/&nbsp;|\u00A0/g, ' ')) }}
                  />
                )}

                <div className="flex flex-col gap-8 mb-8">
                  {groupedFields.map((item) => {
                    if (item.isGroup) {
                      const visibleFields = item.fields.filter(f => evaluateFieldLogic(f.logic, formData));
                      if (visibleFields.length === 0) return null;
                      return (
                        <div key={item.key} className="p-6 rounded-xl border border-[#222] bg-[#0a0a0a] flex flex-col gap-6">
                          <h4 className="text-[11px] font-bold tracking-widest text-text-tertiary uppercase flex items-center gap-1">
                            {item.title} <span className="text-semantic-error text-lg leading-none">*</span>
                          </h4>
                          <div className="flex flex-col gap-6">
                            {visibleFields.map(field => (
                              <RegistrationField
                                key={field.id}
                                field={field}
                                value={formData[field.key]}
                                error={fieldErrors[field.key]}
                                onChange={handleFieldChange}
                                disabled={submitting}
                                darkContext={true}
                                consumedOptions={consumedOptions}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    }

                    const isVisible = evaluateFieldLogic(item.logic, formData);
                    if (!isVisible) return null;

                    if (item.type === 'payment_total') {
                      if (totalAmount <= 0) return null;
                      return (
                        <div key={item.id} className="bg-[#0a0a0a] border border-[#22c55e]/30 rounded-xl overflow-hidden shadow-[0_0_15px_rgba(34,197,94,0.1)]">
                          <div className="flex flex-col px-5 py-4 bg-[#22c55e]/10">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-bold text-text-secondary uppercase tracking-widest">Subtotal</span>
                              <span className={`text-lg font-black ${appliedCoupon ? 'text-text-tertiary line-through' : 'text-[#22c55e]'}`}>{formatMoney(totalAmount, event?.organization?.currency)}</span>
                            </div>
                            
                            {appliedCoupon && (
                              <div className="flex items-center justify-between mb-2 text-brand-primary">
                                <span className="text-sm font-bold uppercase tracking-widest">Descuento ({appliedCoupon.code})</span>
                                <span className="text-lg font-black">- {formatMoney(totalAmount - finalAmount, event?.organization?.currency)}</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#22c55e]/20">
                              <span className="text-base font-bold text-text-primary uppercase tracking-widest">Total a pagar</span>
                              <span className="text-2xl font-black text-[#22c55e]">{formatMoney(finalAmount, event?.organization?.currency)}</span>
                            </div>
                          </div>
                          {isLastStep && paymentInstructions && (
                            <div className="p-5 border-t border-[#22c55e]/20">
                              <h4 className="flex items-center gap-2 mb-3 text-text-primary font-bold text-sm uppercase tracking-wide">
                                <BadgeDollarSign size={18} className="text-[#22c55e]" />
                                Instrucciones de Pago
                              </h4>
                              <p className="whitespace-pre-wrap text-text-secondary text-sm leading-relaxed">{paymentInstructions}</p>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <RegistrationField
                        key={item.id}
                        field={item}
                        value={formData[item.key]}
                        error={fieldErrors[item.key]}
                        onChange={handleFieldChange}
                        disabled={submitting}
                        darkContext={true}
                        consumedOptions={consumedOptions}
                      />
                    );
                  })}
                </div>



                {/* Total y pago reubicado al final del formulario si no se insertó dinámicamente */}
                {!hasPaymentTotalField && totalAmount > 0 && (
                  <div className="mb-8 bg-[#0a0a0a] border border-[#22c55e]/30 rounded-xl overflow-hidden shadow-[0_0_15px_rgba(34,197,94,0.1)]">
                    <div className="flex flex-col px-5 py-4 bg-[#22c55e]/10">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-bold text-text-secondary uppercase tracking-widest">Subtotal</span>
                        <span className={`text-lg font-black ${appliedCoupon ? 'text-text-tertiary line-through' : 'text-[#22c55e]'}`}>{formatMoney(totalAmount, event?.organization?.currency)}</span>
                      </div>
                      
                      {appliedCoupon && (
                        <div className="flex items-center justify-between mb-2 text-brand-primary">
                          <span className="text-sm font-bold uppercase tracking-widest">Descuento ({appliedCoupon.code})</span>
                          <span className="text-lg font-black">- {formatMoney(totalAmount - finalAmount, event?.organization?.currency)}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#22c55e]/20">
                        <span className="text-base font-bold text-text-primary uppercase tracking-widest">Total a pagar</span>
                        <span className="text-2xl font-black text-[#22c55e]">{formatMoney(finalAmount, event?.organization?.currency)}</span>
                      </div>
                    </div>
                    {isLastStep && paymentInstructions && (
                      <div className="p-5 border-t border-[#22c55e]/20">
                        <h4 className="flex items-center gap-2 mb-3 text-text-primary font-bold text-sm uppercase tracking-wide">
                          <BadgeDollarSign size={18} className="text-[#22c55e]" />
                          Instrucciones de Pago
                        </h4>
                        <p className="whitespace-pre-wrap text-text-secondary text-sm leading-relaxed">{paymentInstructions}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Coupon Input Area */}
                {isLastStep && totalAmount > 0 && !appliedCoupon && (
                  <div className="mb-8 flex flex-col gap-2">
                    <label className="text-sm font-bold text-text-secondary uppercase tracking-wider">¿Tienes un código de descuento?</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="Ingresa tu código"
                        className="flex-1 bg-[#111] border border-[#333] rounded-xl px-4 py-3 text-text-primary uppercase placeholder:text-text-tertiary focus:outline-none focus:border-brand-primary"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={validatingCoupon || !couponCode}
                        className="px-6 py-3 bg-[#222] hover:bg-[#333] text-text-primary font-bold rounded-xl transition-colors disabled:opacity-50"
                      >
                        {validatingCoupon ? <Loader2 size={18} className="animate-spin" /> : 'Aplicar'}
                      </button>
                    </div>
                    {couponError && <span className="text-sm text-semantic-error">{couponError}</span>}
                  </div>
                )}
                {isLastStep && appliedCoupon && (
                  <div className="mb-8 flex items-center justify-between p-4 bg-brand-primary/10 border border-brand-primary/30 rounded-xl">
                    <div className="flex flex-col">
                      <span className="text-brand-primary font-bold uppercase tracking-wider">Cupón aplicado: {appliedCoupon.code}</span>
                      <span className="text-sm text-text-secondary">Descuento aplicado al total</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="text-text-tertiary hover:text-semantic-error transition-colors text-sm underline"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-4 pt-8 border-t border-[#222]">
                  {sectionHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={submitting}
                      className="w-full sm:w-auto min-w-[140px] flex items-center justify-center px-6 py-3.5 bg-transparent hover:bg-[#111] text-text-secondary font-bold uppercase text-sm rounded-xl transition-all disabled:opacity-50 border border-[#222]"
                    >
                      <ArrowLeft size={18} className="mr-2" />
                      Atrás
                    </button>
                  )}
                  
                  <button
                    type="submit"
                    disabled={submitting || isDraft}
                    className="w-full sm:w-auto min-w-[200px] flex items-center justify-center gap-2 px-8 py-3.5 bg-[#22c55e] hover:bg-[#16a34a] text-[#0a0a0a] font-black uppercase tracking-widest text-sm rounded-xl border border-[#0a0a0a] shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Procesando...
                      </>
                    ) : isLastStep ? (
                      <>
                        {schema.submitLabel || 'Completar registro'}
                        {finalAmount > 0 && ` (${formatMoney(finalAmount, event?.organization?.currency)})`}
                        <CheckCircle2 size={18} />
                      </>
                    ) : (
                      <>
                        Siguiente
                        <ArrowRight size={18} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            );
          })()}
        </div>
      </main>
      
      <footer className="py-8 text-center text-xs font-bold tracking-widest text-text-tertiary relative z-10 opacity-70">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 mb-4 text-[10px] uppercase">
          <button onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-text-secondary transition-colors">Términos y Condiciones</button>
          <span className="hidden sm:inline">•</span>
          <button onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-text-secondary transition-colors">Política de Privacidad</button>
        </div>
        <p className="uppercase">Potenciado por <strong className="text-text-secondary tracking-wider"><BrandLogo /></strong></p>
      </footer>
      
      <LegalModal 
        isOpen={legalModal.isOpen} 
        onClose={() => setLegalModal({ ...legalModal, isOpen: false })} 
        defaultTab={legalModal.tab}
      />
    </div>
  );
}
