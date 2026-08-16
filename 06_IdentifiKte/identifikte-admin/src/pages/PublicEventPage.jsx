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
  User,
  HeartPulse,
  PhoneCall,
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
    
    const emergencyGroup = { isGroup: true, title: 'CONTACTO DE EMERGENCIA', icon: PhoneCall, key: 'emergency_group', fields: [] };
    const medicalGroup = { isGroup: true, title: 'INFORMACIÓN MÉDICA', icon: HeartPulse, key: 'medical_group', fields: [] };
    const personalGroup = { isGroup: true, title: 'DATOS PERSONALES', icon: User, key: 'personal_group', fields: [] };
    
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
    let personalAdded = false;
    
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
        // Enforce implicit personal group for the rest
        if (!personalAdded) {
          finalFields.push(personalGroup);
          personalAdded = true;
        }
        personalGroup.fields.push(field);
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
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-surface p-8 text-center">
        <AlertCircle size={48} className="text-danger" />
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

  // Image priority: event logo → event cover → org logo → Identifikte default
  const resolvedEventImage = getFullLogoUrl(
    settings?.logo_url || coverUrl || event?.organization?.branding?.logo_url
  ) || logo;
  const resolvedImageIsDefault = resolvedEventImage === logo;
  const resolvedImageLabel = settings?.logo_url || coverUrl
    ? title
    : event?.organization?.name || 'Identifikte';
  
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
    <div className="min-h-screen bg-[#121416] text-[#F5F7F6] page-transition-enter" data-theme="dark" ref={topRef}>
      {event && (
        <SEO 
          title={title}
          description={description}
          image={resolvedEventImage}
          url={window.location.href}
          favicon={resolvedEventImage}
          eventData={event}
        />
      )}
      <header className="absolute top-0 w-full z-50 bg-[#121416]/90 backdrop-blur-md border-b border-[#30383A]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={logo} alt="Identifikte" className="w-6 h-6 brightness-0 invert" />
            <BrandLogo className="brightness-0 invert hidden sm:block" />
          </div>
          {event?.organization?.name && (
            <span className="text-[#A7AFAC] text-xs font-semibold tracking-wider uppercase">
              {event.organization.name}
            </span>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-20 sm:py-28 relative z-10">
        
        {/* EVENT HEADER REFINED */}
        <div className="flex flex-col items-center text-center mb-10">
          <div className="flex flex-col items-center mb-6">
            {!resolvedImageIsDefault && !settings?.logo_url && !coverUrl && event?.organization?.name && (
              <span className="text-xs font-bold tracking-widest uppercase text-[#747D79] mb-3">Presentado por</span>
            )}
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-[#30383A] bg-[#1A1E1F] flex items-center justify-center p-2 shadow-lg">
              <img
                src={resolvedEventImage}
                alt={resolvedImageLabel}
                className={`max-w-full max-h-full object-contain${resolvedImageIsDefault ? ' brightness-0 invert opacity-40' : ''}`}
              />
            </div>
          </div>
          
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[#F5F7F6] mb-4 leading-tight">
            {title}
          </h1>
          
          {description && (
            <p className="text-base sm:text-lg text-[#A7AFAC] leading-relaxed max-w-2xl mx-auto mb-6">
              {description}
            </p>
          )}

          <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#1A1E1F] border border-[#30383A] rounded-full text-sm font-semibold text-[#A7AFAC]">
            <Users size={16} className="text-[#22B982]" />
            <span>
              {capacity === null ? 'Participación libre' : displayCapacity === 0 ? 'Sin lugares disponibles' : `${displayCapacity} lugares disponibles`}
            </span>
          </div>
        </div>

        <div id="registro" className="w-full">
          {(() => {
            if (paymentStatus === 'verifying') {
              return (
                <div className="flex flex-col items-center text-center py-16 px-6 bg-[#1A1E1F] rounded-3xl border border-[#30383A] shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-500">
                  <div className="absolute inset-0 bg-[#22B982]/5 animate-pulse rounded-3xl"></div>
                  
                  <div className="relative mb-8 mt-4">
                    <div className="absolute inset-0 bg-[#22B982]/10 rounded-full blur-2xl animate-pulse"></div>
                    <div className="absolute inset-0 border-[2px] border-[#22B982]/20 rounded-full animate-[spin_3s_linear_infinite]"></div>
                    <div className="relative w-20 h-20 bg-[#1A1E1F] rounded-full flex items-center justify-center border border-[#22B982] shadow-[0_0_20px_rgba(34,185,130,0.15)] z-10">
                      <RefreshCw size={32} className="text-[#22B982] animate-spin" />
                    </div>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-black text-[#F5F7F6] mb-4 tracking-tight relative z-10">
                    Procesando pago...
                  </h2>
                  
                  <div className="flex flex-col gap-2 mb-8 relative z-10 min-h-[4rem] items-center">
                    <p className="text-lg font-semibold text-[#22B982] animate-pulse transition-opacity duration-300">
                      {loadingTexts[loadingTextIndex]}
                    </p>
                    <p className="text-sm text-[#747D79]">Esto puede tardar unos segundos.</p>
                  </div>
                  
                  <div className="flex items-center gap-3 px-5 py-3 rounded-xl bg-[#F0A51B]/10 border border-[#F0A51B]/20 text-[#F0A51B] font-bold text-sm relative z-10">
                    <ShieldCheck size={20} />
                    <span>No cierres esta pantalla.</span>
                  </div>
                </div>
              );
            }

            if (successMessage && paymentStatus !== 'rejected') {
              const s = rawMpStatus || paymentStatus;
              
              let config = {
                title: '¡Inscripción Exitosa!',
                message: successMessage,
                icon: <CheckCircle2 size={56} className="text-[#22B982] mb-6" />,
                alertClass: 'bg-[#22B982]/10 border-[#22B982]/20 text-[#22B982]',
                alertText: 'Te enviamos un correo con los detalles de tu entrada.',
                showWallet: true
              };

              if (s === 'pending') {
                const orgName = event?.organization?.name || 'la organización';
                const contactEmail = event?.organization?.email_settings?.sender_email || event?.settings?.email_sender || 'la organización';
                
                config = {
                  title: 'Pago Pendiente / En Revisión',
                  message: `Tu pago está pendiente. En cuanto el staff de ${orgName} lo confirme te llegará automáticamente tu QR al correo.`,
                  icon: <Clock size={56} className="text-[#F0A51B] mb-6" />,
                  alertClass: 'bg-[#F0A51B]/10 border-[#F0A51B]/20 text-[#F0A51B]',
                  alertText: `Si tienes dudas escríbenos a ${contactEmail}`,
                  showWallet: false
                };
              } else if (s === 'in_process' || s === 'authorized') {
                config = {
                  title: 'Pago en Proceso',
                  message: 'Estamos procesando tu pago. Puede demorar unos minutos.',
                  icon: <Loader2 size={56} className="animate-spin text-[#22B982] mb-6" />,
                  alertClass: 'bg-[#22B982]/5 border-[#22B982]/20 text-[#22B982]',
                  alertText: 'Te enviaremos tu entrada por correo una vez finalizado.',
                  showWallet: false
                };
              }

              return (
                <div className="flex flex-col items-center text-center py-12 px-6 bg-[#1A1E1F] rounded-3xl border border-[#30383A] shadow-xl animate-in fade-in zoom-in duration-300">
                  {config.icon}
                  <h2 className="text-2xl font-bold text-[#F5F7F6] mb-3">{config.title}</h2>
                  <p className="text-base text-[#A7AFAC] mb-8 max-w-md">{config.message}</p>
                  
                  <div className={`flex items-center gap-3 px-6 py-4 rounded-xl font-semibold border text-sm ${config.alertClass}`}>
                    <Ticket size={20} />
                    <span>{config.alertText}</span>
                  </div>

                  {config.showWallet && requiresPassword && (
                    <div className="mt-8 w-full max-w-sm">
                      <a 
                        href={import.meta.env.VITE_ATTENDEE_APP_URL || 'http://localhost:5173'}
                        className="flex items-center justify-center gap-2 bg-[#22B982] text-[#07110D] px-8 py-4 rounded-2xl font-black text-lg hover:bg-[#1B9A6D] transition-colors shadow-lg shadow-[#22B982]/10"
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
                <div className="text-center py-12 px-4 bg-[#1A1E1F] rounded-3xl border border-[#30383A] shadow-xl">
                  <div className="inline-flex items-center px-4 py-1.5 bg-[#EF5B5B]/10 text-[#EF5B5B] font-extrabold text-sm uppercase tracking-wide rounded-full mb-6">
                    Agotado
                  </div>
                  <h2 className="text-2xl font-bold text-[#F5F7F6] mb-3">Lo sentimos, las entradas están agotadas</h2>
                  <p className="text-lg text-[#A7AFAC]">No quedan lugares disponibles para este evento en este momento.</p>
                </div>
              );
            }

            return (
            <div className="w-full">
              {(showSchemaHeader || (schema.description && !schema.description?.includes('Datos requeridos'))) && (
                <div className="mb-8 pb-6 border-b border-[#30383A]">
                  {showSchemaHeader && <h2 className="text-2xl font-bold tracking-tight text-[#F5F7F6] text-center mb-4">{schema.title}</h2>}
                  {schema.description && !schema.description?.includes('Datos requeridos') && (
                    <div className="prose prose-invert prose-sm md:prose-base mx-auto text-[#A7AFAC] ql-render [&_*]:!bg-transparent [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((schema.description || '').replace(/&nbsp;|\u00A0/g, ' ')) }}
                    />
                  )}
                </div>
              )}

              {isDraft && (
                <div className="flex items-start gap-3 p-4 mb-6 bg-[#F0A51B]/10 border border-[#F0A51B]/20 text-[#F0A51B] rounded-xl text-sm font-medium">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>Este evento se encuentra en modo borrador. Las inscripciones están deshabilitadas. Para publicarlo, cambia su estado a "Activo" en la configuración.</span>
                </div>
              )}

              {schema.sections.length > 1 && (
                <div className="flex justify-center mb-6">
                  <div className="inline-flex items-center bg-[#1A1E1F] border border-[#30383A] text-[#22B982] font-bold text-xs px-4 py-1.5 rounded-full uppercase tracking-wider">
                    Paso {sectionHistory.length + 1} de {schema.sections.length}
                  </div>
                </div>
              )}

              {formError && (
                <div className="flex items-start gap-3 p-4 mb-6 bg-[#EF5B5B]/10 border border-[#EF5B5B]/20 text-[#EF5B5B] rounded-xl text-sm font-medium">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleNext}>
                {showSectionHeader && currentSection.title && <h3 className="text-xl font-bold text-[#F5F7F6] text-center mb-4">{currentSection.title}</h3>}
                {currentSection.description && (
                  <div className="prose prose-invert prose-sm md:prose-base mx-auto mb-8 text-[#A7AFAC] ql-render [&_*]:!bg-transparent [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((currentSection.description || '').replace(/&nbsp;|\u00A0/g, ' ')) }}
                  />
                )}

                <div className="flex flex-col gap-6 mb-8">
                  {groupedFields.map((item) => {
                    if (item.isGroup) {
                      const visibleFields = item.fields.filter(f => evaluateFieldLogic(f.logic, formData));
                      if (visibleFields.length === 0) return null;
                      
                      const IconComponent = item.icon || User;
                      
                      return (
                        <div key={item.key} className="p-6 sm:p-8 rounded-2xl border border-[#30383A] bg-[#1A1E1F] shadow-sm flex flex-col gap-6 transition-all hover:border-[#30383A]/80">
                          <h4 className="text-xs font-black tracking-widest text-[#F5F7F6] uppercase flex items-center gap-2 border-b border-[#30383A] pb-4">
                            <IconComponent size={16} className="text-[#22B982]" />
                            {item.title}
                          </h4>
                          <div className="flex flex-col gap-5">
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
                        <div key={item.id} className="bg-[#1A1E1F] border border-[#22B982]/30 rounded-2xl overflow-hidden shadow-lg">
                          <div className="flex flex-col px-6 py-5 bg-[#22B982]/5">
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-xs font-bold text-[#A7AFAC] uppercase tracking-widest">Subtotal</span>
                              <span className={`text-lg font-black ${appliedCoupon ? 'text-[#747D79] line-through' : 'text-[#F5F7F6]'}`}>{formatMoney(totalAmount, event?.organization?.currency)}</span>
                            </div>
                            
                            {appliedCoupon && (
                              <div className="flex items-center justify-between mb-3 text-[#22B982]">
                                <span className="text-xs font-bold uppercase tracking-widest">Descuento ({appliedCoupon.code})</span>
                                <span className="text-lg font-black">- {formatMoney(totalAmount - finalAmount, event?.organization?.currency)}</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between mt-3 pt-4 border-t border-[#30383A]">
                              <span className="text-sm font-bold text-[#F5F7F6] uppercase tracking-widest">Total a pagar</span>
                              <span className="text-3xl font-black text-[#22B982]">{formatMoney(finalAmount, event?.organization?.currency)}</span>
                            </div>
                          </div>
                          {isLastStep && paymentInstructions && (
                            <div className="p-6 border-t border-[#30383A] bg-[#1A1E1F]">
                              <h4 className="flex items-center gap-2 mb-3 text-[#F5F7F6] font-bold text-xs uppercase tracking-widest">
                                <BadgeDollarSign size={16} className="text-[#22B982]" />
                                Instrucciones de Pago
                              </h4>
                              <p className="whitespace-pre-wrap text-[#A7AFAC] text-sm leading-relaxed">{paymentInstructions}</p>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Fallback for fields not assigned to any group
                    return (
                      <div className="p-6 rounded-2xl border border-[#30383A] bg-[#1A1E1F]" key={item.id}>
                        <RegistrationField
                          field={item}
                          value={formData[item.key]}
                          error={fieldErrors[item.key]}
                          onChange={handleFieldChange}
                          disabled={submitting}
                          darkContext={true}
                          consumedOptions={consumedOptions}
                        />
                      </div>
                    );
                  })}
                </div>

                {!hasPaymentTotalField && totalAmount > 0 && (
                  <div className="mb-8 bg-[#1A1E1F] border border-[#22B982]/30 rounded-2xl overflow-hidden shadow-lg">
                    <div className="flex flex-col px-6 py-5 bg-[#22B982]/5">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-[#A7AFAC] uppercase tracking-widest">Subtotal</span>
                        <span className={`text-lg font-black ${appliedCoupon ? 'text-[#747D79] line-through' : 'text-[#F5F7F6]'}`}>{formatMoney(totalAmount, event?.organization?.currency)}</span>
                      </div>
                      
                      {appliedCoupon && (
                        <div className="flex items-center justify-between mb-3 text-[#22B982]">
                          <span className="text-xs font-bold uppercase tracking-widest">Descuento ({appliedCoupon.code})</span>
                          <span className="text-lg font-black">- {formatMoney(totalAmount - finalAmount, event?.organization?.currency)}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between mt-3 pt-4 border-t border-[#30383A]">
                        <span className="text-sm font-bold text-[#F5F7F6] uppercase tracking-widest">Total a pagar</span>
                        <span className="text-3xl font-black text-[#22B982]">{formatMoney(finalAmount, event?.organization?.currency)}</span>
                      </div>
                    </div>
                    {isLastStep && paymentInstructions && (
                      <div className="p-6 border-t border-[#30383A] bg-[#1A1E1F]">
                        <h4 className="flex items-center gap-2 mb-3 text-[#F5F7F6] font-bold text-xs uppercase tracking-widest">
                          <BadgeDollarSign size={16} className="text-[#22B982]" />
                          Instrucciones de Pago
                        </h4>
                        <p className="whitespace-pre-wrap text-[#A7AFAC] text-sm leading-relaxed">{paymentInstructions}</p>
                      </div>
                    )}
                  </div>
                )}

                {isLastStep && totalAmount > 0 && !appliedCoupon && (
                  <div className="mb-8 p-6 rounded-2xl border border-[#30383A] bg-[#1A1E1F] flex flex-col gap-3">
                    <label className="text-xs font-bold text-[#F5F7F6] uppercase tracking-widest">¿Tienes un código de descuento?</label>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="Ingresa tu código"
                        className="flex-1 bg-[#121416] border border-[#30383A] rounded-xl px-4 py-3.5 text-[#F5F7F6] uppercase placeholder:text-[#747D79] focus:outline-none focus:border-[#22B982]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={validatingCoupon || !couponCode}
                        className="px-8 py-3.5 bg-[#30383A] hover:bg-[#30383A]/80 text-[#F5F7F6] font-bold rounded-xl transition-colors disabled:opacity-50 text-sm uppercase tracking-widest"
                      >
                        {validatingCoupon ? <Loader2 size={16} className="animate-spin" /> : 'Aplicar'}
                      </button>
                    </div>
                    {couponError && <span className="text-xs font-semibold text-[#EF5B5B] mt-1">{couponError}</span>}
                  </div>
                )}
                {isLastStep && appliedCoupon && (
                  <div className="mb-8 flex items-center justify-between p-5 bg-[#22B982]/10 border border-[#22B982]/20 rounded-2xl">
                    <div className="flex flex-col">
                      <span className="text-[#22B982] font-bold uppercase tracking-widest text-sm mb-1">Cupón aplicado: {appliedCoupon.code}</span>
                      <span className="text-xs text-[#A7AFAC]">Descuento aplicado al total de tu compra</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="text-[#A7AFAC] hover:text-[#EF5B5B] transition-colors text-xs font-semibold underline uppercase tracking-widest"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8">
                  {sectionHistory.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={submitting}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-4 bg-transparent hover:bg-[#1A1E1F] text-[#A7AFAC] hover:text-[#F5F7F6] font-bold uppercase tracking-widest text-xs rounded-xl transition-all disabled:opacity-50 border border-[#30383A]"
                    >
                      <ArrowLeft size={16} />
                      Atrás
                    </button>
                  ) : <div className="hidden sm:block"></div>}
                  
                  <button
                    type="submit"
                    disabled={submitting || isDraft}
                    className="w-full sm:w-auto flex items-center justify-center gap-3 px-10 py-4 bg-[#22B982] hover:bg-[#1B9A6D] text-[#07110D] font-black uppercase tracking-widest text-sm rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_4px_14px_rgba(34,185,130,0.2)]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Procesando
                      </>
                    ) : isLastStep ? (
                      <>
                        {schema.submitLabel || 'Enviar inscripción'}
                        <ArrowRight size={18} />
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
      
      <footer className="py-12 mt-10 border-t border-[#30383A] bg-[#121416]">
        <div className="max-w-4xl mx-auto px-6 flex flex-col items-center gap-6">
          <div className="flex items-center gap-3 opacity-60">
            <img src={logo} alt="Identifikte" className="w-5 h-5 brightness-0 invert" />
            <BrandLogo className="brightness-0 invert h-4" />
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-xs font-semibold tracking-widest text-[#A7AFAC] uppercase">
            <button type="button" onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-[#F5F7F6] transition-colors">Términos y Condiciones</button>
            <span className="hidden sm:inline text-[#30383A]">•</span>
            <button type="button" onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-[#F5F7F6] transition-colors">Política de Privacidad</button>
          </div>
          <p className="text-[10px] text-[#747D79] uppercase tracking-widest mt-4">
            Plataforma oficial de eventos protegida
          </p>
        </div>
      </footer>
      
      <LegalModal 
        isOpen={legalModal.isOpen} 
        onClose={() => setLegalModal({ ...legalModal, isOpen: false })} 
        defaultTab={legalModal.tab}
      />
    </div>
  );
}
