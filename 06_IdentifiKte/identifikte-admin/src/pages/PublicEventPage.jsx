import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import 'react-quill-new/dist/quill.snow.css';
import {
  ArrowRight,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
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
  Mail,
} from 'lucide-react';
import api from '../services/api';
import { API_BASE_URL } from '../services/apiBaseUrl';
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
import { Loader } from '../components/ui/Loader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SEO } from '../components/ui/SEO';
import { BrandLogo } from '../components/ui/BrandLogo';
const logo = '/identifikte-isotipo.svg';
import LegalModal from '../components/legal/LegalModal';
import { PaymentSummary } from '../components/registration/PaymentSummary';
import RegistrationClosedNotice from '../components/registration/RegistrationClosedNotice';
import { PublicEventInfoContent } from './PublicEventInfoPage';
import { formatMoney } from '../utils/publicEventPresentation';
import { isEventEnded } from '../utils/eventCompletion';
import { estimateTicketPrice, PRICE_MODES } from '../utils/ticketPricing';
import {
  acceptRegistrationAndContinue,
  clearPublicRegistrationDraft,
  loadPublicRegistrationDraft,
  savePublicRegistrationDraft,
} from '../utils/publicRegistrationDraft';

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
  const { data: eventResponse, loading, error, execute: fetchEvent, setData: setEventResponse } = useApi(fetchEventApi, true);
  const event = eventResponse?.data?.data?.event;
  const consumedOptions = eventResponse?.data?.data?.consumedOptions || {};
  const settings = event?.settings;
  const [publicPage, setPublicPage] = useState(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [eventForcedClosed, setEventForcedClosed] = useState(false);

  useEffect(() => {
    const endTime = new Date(event?.endDate).getTime();
    if (event?.status !== 'active' || event.registrationClosed || !Number.isFinite(endTime)) return undefined;
    let timer;
    const updateUntilClosed = () => {
      const now = Date.now();
      setClockNow(now);
      const remaining = endTime - now;
      if (remaining > 0) timer = setTimeout(updateUntilClosed, Math.min(remaining, 60_000));
    };
    timer = setTimeout(updateUntilClosed, Math.min(Math.max(endTime - Date.now(), 0), 60_000));
    return () => clearTimeout(timer);
  }, [event?.endDate, event?.registrationClosed, event?.status]);

  useEffect(() => {
    if (event?.status !== 'active' || event.registrationClosed || eventForcedClosed) return undefined;
    let active = true;
    const refreshPublicAvailability = async () => {
      try {
        const response = await api.get(`/api/public/events/${slug}`);
        if (!active) return;
        setEventResponse(response);
        if (response.data?.data?.event?.registrationClosed) setEventForcedClosed(true);
      } catch {
        // Keep the current form usable if a background availability refresh fails.
      }
    };
    const timer = setInterval(refreshPublicAvailability, 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [event?.registrationClosed, event?.status, eventForcedClosed, setEventResponse, slug]);

  useEffect(() => setEventForcedClosed(false), [slug]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  
  const [formData, setFormData] = useState(() => loadPublicRegistrationDraft(slug));
  const draftSlugRef = useRef(slug);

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

  useEffect(() => {
    let active = true;
    setPublicPage(null);
    api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (active) setPublicPage(data.data); })
      .catch(() => { if (active) setPublicPage(null); });
    return () => { active = false; };
  }, [slug, event?.id]);

  const baseSchema = useMemo(() => {
    if (!event?.registrationFormSchema) return null;
    const normalized = normalizeSectionedSchema(event.registrationFormSchema);
    const ticketField = normalized.sections.flatMap((section) => section.fields).find((field) => field.key === 'ticket_type');
    if (ticketField && event.ticketTypes?.length) {
      Object.assign(ticketField, { type: 'select', label: ticketField.label || 'Tipo de entrada', placeholder: '', options: event.ticketTypes.map((ticket) => ({ id: ticket.id, value: ticket.name, label: ticket.name, price: null, limit: ticket.quantity, available: ticket.available, description: ticket.description })) });
      normalized.fields = normalized.sections.flatMap((section) => section.fields);
    }
    return normalized;
  }, [event?.registrationFormSchema, event?.ticketTypes]);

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

  useEffect(() => {
    if (draftSlugRef.current !== slug) {
      draftSlugRef.current = slug;
      setFormData(loadPublicRegistrationDraft(slug));
      return;
    }
    savePublicRegistrationDraft(slug, formData, allInputFields);
  }, [formData, slug, allInputFields]);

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
      if (event.ticketTypes?.length === 1 && !payload.ticket_type) {
        payload.ticket_type = event.ticketTypes[0].name;
      }
      if (appliedCoupon) {
        payload.coupon_code = appliedCoupon.code;
      }
      
      // We must serialize additional_data and upload any files first
      for (const [key, value] of Object.entries(payload.additional_data)) {
        if (value instanceof File) {
          if (event?.entitlements?.fileUploads !== true) {
            throw new Error('Los adjuntos no están disponibles para este evento actualmente.');
          }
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
            if (uploadErr.response?.data?.error?.code === 'EVENT_FINISHED') setEventForcedClosed(true);
            const backendMsg = uploadErr.response?.data?.error?.message || uploadErr.response?.data?.message;
            if (backendMsg) {
              throw new Error(backendMsg);
            }
            throw new Error(`Error al subir el archivo para ${key}`);
          }
        }
      }

      await acceptRegistrationAndContinue({
        acceptRegistration: () => api.post(`/api/public/events/${event.slug}/registrations`, payload),
        getCheckoutUrl: (response) => response?.data?.data?.checkout_url || response?.data?.data?.checkout?.checkoutUrl,
        clearDraft: () => clearPublicRegistrationDraft(slug),
        redirect: (checkoutUrl) => { window.location.href = checkoutUrl; },
        onCompleted: (response) => {
          const result = response?.data?.data;
          setPaymentStatus(result?.payment_status || 'paid');
          setSuccessMessage(result?.message || '¡Tu inscripción ha sido confirmada!');
          scrollToTop();
          setSubmitting(false);
        },
      });
    } catch (err) {
      if (err.response?.data?.error?.code === 'EVENT_FINISHED') setEventForcedClosed(true);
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

  const API_URL = API_BASE_URL;

  const getFullLogoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('/')) {
      return `${API_URL}${url}`;
    }
    return url;
  };

  const { name: eventTitle, description: eventDescription, startDate: eventStartDate, endDate: eventEndDate, location: eventLocation, capacity, availableSpots, coverUrl, status } = event;
  const title = publicPage?.event?.name || eventTitle;
  const description = publicPage?.event?.description || eventDescription;
  const startDate = publicPage?.event?.startDate || eventStartDate;
  const endDate = publicPage?.event?.endDate || eventEndDate;
  const location = publicPage?.event?.location || eventLocation;
  const displayRegistrationLabel = event.registrationMode === 'quick' ? 'Comprar entrada'
    : event.registrationMode === 'basic' ? 'Inscribirme'
      : (schema.submitLabel || 'Enviar inscripción');
  const resolvedBranding = event.branding || {};
  const publicTheme = resolvedBranding.theme || {};
  const brandingLogo = resolvedBranding.source === 'IDENTIFIKTE' ? '' : resolvedBranding.logo;
  // Use availableSpots for rendering remaining places
  const displayCapacity = availableSpots !== undefined ? availableSpots : capacity;
  const isSoldOut = capacity !== null && displayCapacity <= 0;
  const isDraft = status === 'draft';
  const isRegistrationClosed = eventForcedClosed || Boolean(event.registrationClosed)
    || isEventEnded({ status, endDate }, new Date(clockNow));
  const isPaymentResultScreen = paymentStatus === 'verifying'
    || (Boolean(successMessage) && paymentStatus !== 'rejected');

  // Branding fallback is resolved by the public API once for the whole experience.
  const resolvedEventImage = getFullLogoUrl(
    resolvedBranding.visualImage || brandingLogo || settings?.logo_url || coverUrl
  ) || logo;
  const resolvedImageIsDefault = resolvedEventImage === logo;
  const resolvedImageLabel = brandingLogo || settings?.logo_url || coverUrl
    ? title
    : resolvedBranding.organizationName || 'Identifikte';
  
  const isLastStep = currentSection ? (evaluateSectionNavigation(currentSection.navigation, formData) === 'submit' || currentSectionIndex >= schema.sections.length - 1) : false;
  
  const selectedTicket = event.ticketTypes?.find((ticket) => ticket.name === formData.ticket_type) || (event.ticketTypes?.length === 1 ? event.ticketTypes[0] : null);
  const basePrice = Number(event.ticketTypes?.length ? selectedTicket?.price || 0 : event.price || 0);
  const calculatedAdditions = calculateTotal(schema, formData);
  const totalAmount = basePrice + calculatedAdditions;
  
  let baseAmount = totalAmount;
  let discountAmount = 0;
  if (appliedCoupon && totalAmount > 0) {
    if (appliedCoupon.discount_type === 'percentage') {
      discountAmount = (totalAmount * (appliedCoupon.discount_value / 100));
    } else {
      discountAmount = appliedCoupon.discount_value;
    }
    baseAmount = totalAmount - discountAmount;
    if (baseAmount < 0) baseAmount = 0;
  }
  
  const feePercent = event.paymentProvider === 'manual' ? 0 : (event.feePercent ?? 0);
  const priceQuote = estimateTicketPrice({
    baseAmount,
    feePercent,
    pricingMode: selectedTicket?.pricingMode || event.ticketPricingMode || PRICE_MODES.BASE_PLUS_PLATFORM_FEE,
    mpRatePercent: 0,
  });
  const platformFee = priceQuote.platformFee;
  const buyerTotal = priceQuote.buyerTotal;

  const manualPayment = event?.settings?.payment_methods?.manual;
  const showManualPayment = Boolean(manualPayment?.enabled || event.paymentProvider === 'manual');
  const manualPaymentDetails = [
    manualPayment?.alias && `Alias: ${manualPayment.alias}`,
    manualPayment?.cbu && `CBU/CVU: ${manualPayment.cbu}`,
    manualPayment?.owner && `Titular: ${manualPayment.owner}`,
    manualPayment?.instructions && manualPayment.instructions,
  ].filter(Boolean).join('\n');
  const configuredPaymentInstructions = String(schema.paymentInfo || '').trim();
  const paymentInstructions = configuredPaymentInstructions || (showManualPayment ? manualPaymentDetails : '');
  const paymentProofPattern = /comprobante|transferencia|voucher|receipt|proof/i;
  const firstVisiblePaymentProofIndex = currentSection?.fields.findIndex((item) =>
    item.type === 'file'
    && paymentProofPattern.test(String(item.key || '') + ' ' + String(item.label || ''))
    && evaluateFieldLogic(item.logic, formData)
  ) ?? -1;
  const visiblePaymentTotalIndex = currentSection?.fields.findIndex((item) =>
    item.type === 'payment_total' && evaluateFieldLogic(item.logic, formData)
  ) ?? -1;
  const showPaymentSummaryBeforeProof = firstVisiblePaymentProofIndex !== -1
    && (visiblePaymentTotalIndex === -1 || visiblePaymentTotalIndex > firstVisiblePaymentProofIndex);
  const showSchemaHeader = schema.title && schema.title.toLowerCase() !== 'formulario de inscripcion' && !schema.description?.includes('Datos requeridos');
  const isDefaultSectionTitle = currentSection?.title ? /^Secci[oó]n \d+$/i.test(currentSection.title.trim()) : false;
  const showSectionHeader = currentSection?.title && currentSection.title.toLowerCase() !== 'formulario de inscripcion' && !isDefaultSectionTitle;

  return (
    <div className="min-h-screen bg-[var(--brand-background)] text-[var(--brand-text)] page-transition-enter" data-theme="dark" data-public-branding="true" style={{ '--brand-primary': publicTheme.interactive?.primary || '#22B982', '--brand-primary-hover': publicTheme.interactive?.primaryHover || '#1B9A6D', '--brand-on-primary': publicTheme.interactive?.primaryText || '#07110D', '--brand-background': publicTheme.surfaces?.background || '#121416', '--brand-surface': publicTheme.surfaces?.surface || '#1A1E1F', '--brand-text': publicTheme.foreground?.text || '#F5F7F6', '--brand-text-muted': publicTheme.foreground?.muted || '#A7AFAC', '--brand-border': publicTheme.borders?.default || '#30383A', '--brand-focus': publicTheme.interactive?.focus || '#22B982' }} ref={topRef}>
      {event && (
        <SEO 
          title={title}
          description={description}
          image={resolvedEventImage}
          url={window.location.href}
          favicon={resolvedEventImage}
          eventData={event}
          branding={resolvedBranding}
          customDomain={event.organization?.customDomain}
          pageType="PUBLIC_EVENT"
        />
      )}
      <header className="absolute top-0 w-full z-50 bg-[var(--brand-background)]/90 backdrop-blur-md border-b border-[var(--brand-border)]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={getFullLogoUrl(brandingLogo) || "/identifikte-logo-blanco.svg"} alt={resolvedBranding.logoAlt || "Identifikte"} className="h-5 hidden sm:block" />
            <img src={getFullLogoUrl(brandingLogo) || logo} alt={resolvedBranding.logoAlt || "Identifikte"} className="w-6 h-6 brightness-0 invert sm:hidden" />
          </div>
          {event?.organization?.name && (
            <span className="text-[var(--brand-text-muted)] text-xs font-semibold tracking-wider uppercase">
              {resolvedBranding.organizationName || event.organization.name}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-20 sm:py-24 relative z-10">
        
        {/* EVENT HEADER REFINED */}
        {!publicPage && <div className="flex flex-col items-center text-center mb-10">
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
              {isRegistrationClosed ? 'Evento finalizado' : capacity === null ? 'Participación libre' : displayCapacity === 0 ? 'Sin lugares disponibles' : `${displayCapacity} lugares disponibles`}
            </span>
          </div>
        </div>}

        {!isPaymentResultScreen && publicPage && <div className="mb-10 space-y-4">
          <PublicEventInfoContent embedded branding={{ ...resolvedBranding, logo: getFullLogoUrl(resolvedBranding.logo) }} page={{ ...publicPage, contacts: [], event: { ...publicPage.event, coverImage: publicPage.event.coverImage || settings?.coverImage || settings?.coverUrl || coverUrl, logoUrl: getFullLogoUrl(settings?.logo_url || resolvedBranding.logo), ticketTypes: event.ticketTypes || [], availableSpots } }} />
        </div>}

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
                  icon: <Loader size={56} className="mb-6 text-[#22B982]" decorative />,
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

            if (isRegistrationClosed) {
              const organizationName = resolvedBranding.organizationName || event?.organization?.name;
              return (
                <div className="space-y-4">
                  {paymentStatus === 'rejected' && formError && (
                    <p role="alert" className="rounded-xl border border-[#EF5B5B]/20 bg-[#EF5B5B]/10 p-4 text-sm text-[#EF5B5B]">{formError}</p>
                  )}
                  {event?.status === 'cancelled' ? <div className="rounded-3xl border border-[#EF5B5B]/20 bg-[#1A1E1F] px-6 py-10 text-center"><h2 className="text-2xl font-bold text-[#F5F7F6]">Este evento fue cancelado</h2><p className="mt-3 text-[#A7AFAC]">La organización responsable es {organizationName}. No se aceptan nuevas inscripciones.</p></div> : <RegistrationClosedNotice
                    organizationName={organizationName}
                    logoUrl={brandingLogo ? getFullLogoUrl(brandingLogo) : ''}
                    logoAlt={resolvedBranding.logoAlt}
                    socialLinks={event?.organization?.branding?.social_links}
                  />}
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

                <div className="grid grid-cols-1 gap-x-8 gap-y-5 rounded-2xl border border-[#30383A] bg-[#151A19] p-5 sm:grid-cols-2 sm:p-8 mb-6">
                  {currentSection.fields.map((item) => {
                    const isVisible = evaluateFieldLogic(item.logic, formData);
                    if (!isVisible) return null;

                    if (item.type === 'payment_total') {
                      if (totalAmount <= 0 || showPaymentSummaryBeforeProof) return null;
                      return (
                        <PaymentSummary
                          key={item.id}
                          totalAmount={totalAmount}
                          appliedCoupon={appliedCoupon}
                          discountAmount={discountAmount}
                          platformFee={platformFee}
                          buyerTotal={buyerTotal}
                          pricingMode={event.ticketPricingMode}
                          currency={event?.organization?.currency}
                          paymentInstructions={paymentInstructions}
                          isLastStep={isLastStep}
                          embedded
                        />
                      );
                    }

                    const isPaymentProofUpload = item.type === 'file' && paymentProofPattern.test(`${item.key || ''} ${item.label || ''}`);
                    const fieldNeedsFullWidth = ['file', 'heading', 'paragraph', 'checkbox', 'textarea'].includes(item.type);
                    return (
                      <div key={item.id} className={fieldNeedsFullWidth ? 'sm:col-span-2' : ''}>
                        {isPaymentProofUpload && showPaymentSummaryBeforeProof && totalAmount > 0 && (
                          <PaymentSummary
                            totalAmount={totalAmount}
                            appliedCoupon={appliedCoupon}
                            discountAmount={discountAmount}
                            platformFee={platformFee}
                            buyerTotal={buyerTotal}
                            pricingMode={event.ticketPricingMode}
                            currency={event?.organization?.currency}
                            paymentInstructions={paymentInstructions}
                            isLastStep={isLastStep}
                            embedded
                          />
                        )}
                        <RegistrationField
                          field={item}
                          value={formData[item.key]}
                          error={fieldErrors[item.key]}
                          onChange={handleFieldChange}
                          disabled={submitting}
                          featureLocked={item.type === 'file' && event?.entitlements?.fileUploads === false}
                          darkContext={true}
                          consumedOptions={consumedOptions}
                        />
                      </div>
                    );
                  })}
                </div>

                {!hasPaymentTotalField && totalAmount > 0 && !showPaymentSummaryBeforeProof && (
                  <PaymentSummary
                    totalAmount={totalAmount}
                    appliedCoupon={appliedCoupon}
                    discountAmount={discountAmount}
                    platformFee={platformFee}
                    buyerTotal={buyerTotal}
                    pricingMode={event.ticketPricingMode}
                    currency={event?.organization?.currency}
                    paymentInstructions={paymentInstructions}
                    isLastStep={isLastStep}
                  />
                )}

                {isLastStep && totalAmount > 0 && event.hasDiscountCodes === true && !appliedCoupon && (
                  <div className="mb-8 border-y border-[#30383A] py-5 flex flex-col gap-3">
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
                        className="px-6 py-3 bg-[#1C2824] border border-[#30383A] hover:border-[#22B982]/50 text-[#F5F7F6] font-semibold rounded-lg transition-colors disabled:opacity-50 text-sm"
                      >
                        {validatingCoupon ? <><Loader size={16} decorative /> Validando…</> : 'Aplicar'}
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

                <div className="grid grid-cols-1 items-center gap-3 pt-8 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
                  {sectionHistory.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={submitting}
                      className="w-full sm:w-auto sm:col-start-1 sm:row-start-1 sm:justify-self-start flex items-center justify-center gap-2 px-6 py-4 bg-transparent hover:bg-[#1A1E1F] text-[#A7AFAC] hover:text-[#F5F7F6] font-bold uppercase tracking-widest text-xs rounded-xl transition-all disabled:opacity-50 border border-[#30383A]"
                    >
                      <ArrowLeft size={16} />
                      Atrás
                    </button>
                  ) : <div className="hidden sm:col-start-1 sm:row-start-1 sm:block"></div>}
                  
                  <button
                    type="submit"
                    disabled={submitting || isDraft}
                    className="w-full max-w-[320px] sm:col-start-2 sm:row-start-1 sm:w-auto flex items-center justify-center gap-3 rounded-2xl border border-[#55D7A5]/40 bg-gradient-to-r from-[#22B982] to-[#31C996] px-10 py-4 text-sm font-black uppercase tracking-[0.12em] text-[#07110D] shadow-[0_8px_24px_rgba(34,185,130,0.24)] transition-all duration-200 hover:-translate-y-0.5 hover:from-[#31C996] hover:to-[#22B982] hover:shadow-[0_12px_30px_rgba(34,185,130,0.34)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#55D7A5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121416] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader size={18} decorative />
                        Procesando
                      </>
                    ) : isLastStep ? (
                      <>
                        {displayRegistrationLabel}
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
          {(publicPage?.contacts || []).length > 0 && <section className="w-full border-b border-[#30383A] pb-8 text-center"><h2 className="text-lg font-bold text-[#F5F7F6]">¿Necesitás ayuda? Estamos para acompañarte</h2><p className="mt-1 text-sm text-[#A7AFAC]">Contactá al equipo organizador por el canal que te resulte más cómodo.</p><ul className="mt-5 flex flex-wrap justify-center gap-x-10 gap-y-5">{publicPage.contacts.map((contact) => { const isEmail = contact.phone.includes('@'); return <li key={contact.id} className="text-left"><p className="text-sm font-semibold text-[#F5F7F6]">{contact.label}</p>{contact.description && <p className="mt-1 max-w-sm text-xs text-[#A7AFAC]">{contact.description}</p>}<a href={isEmail ? `mailto:${contact.phone}` : `tel:${contact.phone}`} className="mt-1 inline-flex items-center gap-2 text-sm font-semibold text-[#22B982] transition-colors hover:text-[#55D6A7]">{isEmail ? <Mail size={15} /> : <PhoneCall size={15} />}{contact.phone}</a></li>; })}</ul></section>}
          <div className="flex items-center gap-3">
            <img src="/identifikte-logo-blanco.svg" alt="Identifikte" className="h-5 opacity-50" />
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-xs font-semibold tracking-widest text-[#A7AFAC] uppercase">
            <button type="button" onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-[#F5F7F6] transition-colors">Términos y Condiciones</button>
            <span className="hidden sm:inline text-[#30383A]">•</span>
            <button type="button" onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-[#F5F7F6] transition-colors">Política de Privacidad</button>
          </div>
          <p className="text-[10px] text-[#747D79] uppercase tracking-widest">
            Potenciado por Identifikte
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
