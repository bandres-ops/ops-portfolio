import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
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
} from 'lucide-react';
import api from '../services/api';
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
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import logo from '../assets/logo.svg';

const currencyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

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
    const field = issue.path?.[0];
    if (field && field in acc && !acc[field]) {
      acc[field] = issue.message;
    }
    return acc;
  }, createEmptyFieldErrors(fields));

export default function PublicEventPage() {
  const { slug } = useParams();
  
  const fetchEventApi = useCallback(() => api.get(`/api/public/events/${slug}`), [slug]);
  const { data: eventResponse, loading, error, execute: fetchEvent } = useApi(fetchEventApi, true);
  const event = eventResponse?.data?.data?.event;
  const settings = event?.settings;

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  
  const [formData, setFormData] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [sectionHistory, setSectionHistory] = useState([]); // to go back

  const [emailExists, setEmailExists] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);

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
      setSuccessMessage(data?.data?.message || '¡Tu inscripción ha sido confirmada!');
      scrollToTop();
    } catch (err) {
      if (err.response?.data?.error?.details && Array.isArray(err.response.data.error.details)) {
        setFieldErrors(mapIssuesToFieldErrors(allInputFields, err.response.data.error.details));
        setFormError('Por favor revisa los campos en rojo.');
      } else {
        setFormError(err.response?.data?.error?.message || err.message || 'Ocurrió un error al procesar tu inscripción.');
      }
      scrollToTop();
    } finally {
      setSubmitting(false);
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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-surface-overlay p-8 text-center text-text-secondary">
        <Loader2 size={32} className="animate-spin text-brand-primary" />
        <p>Cargando información del evento...</p>
      </div>
    );
  }

  if (error || !event || !schema) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-surface-overlay p-8 text-center">
        <AlertCircle size={48} className="text-semantic-error" />
        <h1 className="text-3xl font-bold text-text-primary mb-0">Ups, algo salió mal</h1>
        <p className="text-lg text-text-secondary">{error || 'El evento no existe o no está disponible.'}</p>
        <Button onClick={() => window.location.href = '/'}>Volver al inicio</Button>
      </div>
    );
  }

  const getFullLogoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('/')) {
      const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
      return `${baseUrl}${url}`;
    }
    return url;
  };

  const { name: title, description, startDate, endDate, location, capacity, coverUrl, status } = event;
  const isSoldOut = capacity !== null && capacity <= 0;
  const isDraft = status === 'draft';
  
  const currentSection = schema.sections[currentSectionIndex];
  const isLastStep = evaluateSectionNavigation(currentSection.navigation, formData) === 'submit';
  
  const basePrice = Number(event.price || 0);
  const calculatedAdditions = calculateTotal(schema, formData);
  const totalAmount = basePrice + calculatedAdditions;

  return (
    <div className="min-h-screen bg-surface-overlay text-text-primary page-transition-enter" ref={topRef}>
      <header className="bg-surface-white border-b border-border-light sticky top-0 z-50">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center">
            <img src={logo} alt="IdentifiKte logo" className="w-8 h-8" />
            <span className="font-bold text-xl tracking-tight ml-2">IdentifiKte</span>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6 py-8">
        {coverUrl && (
          <div className="w-full h-[240px] sm:h-[320px] rounded-3xl overflow-hidden mb-8 shadow-sm">
            <img src={coverUrl} alt={`Portada de ${title}`} className="w-full h-full object-cover" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-8 items-start">
          <Card className="p-8 sm:p-10 lg:sticky lg:top-[100px] bg-surface-elevated">
            {isSoldOut && (
              <div className="inline-flex items-center px-4 py-1.5 bg-semantic-error/10 text-semantic-error font-extrabold text-sm uppercase tracking-wide rounded-full mb-6">
                Agotado
              </div>
            )}
            
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight text-text-primary mb-4">{title}</h1>
            {description && <p className="text-lg text-text-secondary leading-relaxed mb-8">{description}</p>}

            <div className="flex flex-col gap-6">
              <div className="flex items-start gap-4">
                <CalendarDays size={20} className="text-brand-primary shrink-0 mt-1" />
                <div>
                  <span className="block text-sm font-bold uppercase tracking-wider text-text-tertiary mb-1">Fecha y hora</span>
                  <span className="block text-base font-semibold text-text-primary">{formatDateRange(startDate, endDate)}</span>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <MapPin size={20} className="text-brand-primary shrink-0 mt-1" />
                <div>
                  <span className="block text-sm font-bold uppercase tracking-wider text-text-tertiary mb-1">Ubicación</span>
                  <span className="block text-base font-semibold text-text-primary">{formatLocation(location)}</span>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <Users size={20} className="text-brand-primary shrink-0 mt-1" />
                <div>
                  <span className="block text-sm font-bold uppercase tracking-wider text-text-tertiary mb-1">Capacidad</span>
                  <span className="block text-base font-semibold text-text-primary">
                    {capacity === null ? 'Ilimitada' : capacity === 0 ? 'Sin lugares' : `${capacity} lugares disponibles`}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-8 sm:p-10 shadow-lg bg-surface-elevated" id="registro">
            {successMessage ? (
              <div className="flex flex-col items-center text-center py-10 px-4">
                <CheckCircle2 size={64} className="text-semantic-success mb-6" />
                <h2 className="text-3xl font-bold text-text-primary mb-3">¡Inscripción Exitosa!</h2>
                <p className="text-lg text-text-secondary mb-8">{successMessage}</p>
                <div className="flex items-center gap-3 px-6 py-4 bg-semantic-success/10 border border-semantic-success/30 rounded-xl text-semantic-success font-semibold">
                  <Ticket size={24} />
                  <span>Te enviamos un correo con los detalles de tu entrada.</span>
                </div>
              </div>
            ) : isSoldOut ? (
              <div className="text-center py-10 px-4">
                <h2 className="text-2xl font-bold text-text-primary mb-3">Lo sentimos, las entradas están agotadas</h2>
                <p className="text-lg text-text-secondary">No quedan lugares disponibles para este evento en este momento.</p>
              </div>
            ) : (
              <div>
                <div className={`mb-8 pb-6 border-b border-border-default ${settings?.logo_url ? 'flex flex-col items-center text-center' : ''}`}>
                  {settings?.logo_url && (
                    <img src={getFullLogoUrl(settings.logo_url)} alt="Logo del evento" className="w-24 h-24 rounded-full object-cover mb-5 shadow-lg border-4 border-surface-base" />
                  )}
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary mb-2">{schema.title}</h2>
                  {schema.description && (
                    <div 
                      className="prose prose-sm md:prose-base max-w-none text-text-secondary ql-editor px-0 break-words [&_*]:break-words"
                      dangerouslySetInnerHTML={{ __html: schema.description }}
                    />
                  )}
                </div>

                {isDraft && (
                  <div className="flex items-start gap-3 p-4 mb-6 bg-semantic-warning/10 border border-semantic-warning/30 text-semantic-warning-dark rounded-xl text-sm font-medium">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <span>Este evento se encuentra en modo borrador. Las inscripciones están deshabilitadas. Para publicarlo, cambia su estado a "Activo" en la configuración.</span>
                  </div>
                )}

                {schema.sections.length > 1 && (
                  <div className="inline-flex items-center bg-brand-primary/10 text-brand-primary font-bold text-sm px-4 py-1.5 rounded-full uppercase tracking-wider mb-6">
                    Paso {sectionHistory.length + 1}
                  </div>
                )}

                {formError && (
                  <div className="flex items-start gap-3 p-4 mb-6 bg-semantic-error/10 border border-semantic-error/30 text-semantic-error rounded-xl text-sm font-medium">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleNext}>
                  {currentSection.title && <h3 className="text-xl font-bold text-text-primary mb-2">{currentSection.title}</h3>}
                  {currentSection.description && (
                    <div 
                      className="prose prose-sm md:prose-base max-w-none mb-6 text-text-secondary ql-editor px-0 break-words [&_*]:break-words"
                      dangerouslySetInnerHTML={{ __html: currentSection.description }}
                    />
                  )}

                  <div className="flex flex-col gap-6 mb-8">
                    {currentSection.fields.map((field) => {
                      const isVisible = evaluateFieldLogic(field.logic, formData);
                      if (!isVisible) return null;

                      return (
                        <RegistrationField
                          key={field.id}
                          field={field}
                          value={formData[field.key]}
                          error={fieldErrors[field.key]}
                          onChange={handleFieldChange}
                          disabled={submitting}
                        />
                      );
                    })}
                  </div>

                  {isLastStep && totalAmount > 0 && schema.paymentInfo && (
                    <div className="p-5 rounded-xl bg-surface-overlay border border-border-default mb-8">
                      <h4 className="flex items-center gap-2 mb-3 text-text-primary font-bold text-base">
                        <BadgeDollarSign size={20} className="text-semantic-success" />
                        Instrucciones de Pago
                      </h4>
                      <p className="whitespace-pre-wrap text-text-secondary text-sm">{schema.paymentInfo}</p>
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-4 pt-6 border-t border-border-default">
                    {sectionHistory.length > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleBack}
                        disabled={submitting}
                        className="w-full sm:w-auto"
                      >
                        <ArrowLeft size={18} className="mr-2" />
                        Atrás
                      </Button>
                    )}
                    
                    <Button
                      type="submit"
                      disabled={submitting || isDraft}
                      className="w-full sm:w-auto"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin mr-2" />
                          Procesando...
                        </>
                      ) : isLastStep ? (
                        <>
                          {schema.submitLabel || 'Completar registro'}
                          {totalAmount > 0 && ` (${currencyFormatter.format(totalAmount)})`}
                          <CheckCircle2 size={18} className="ml-2" />
                        </>
                      ) : (
                        <>
                          Siguiente
                          <ArrowRight size={18} className="ml-2" />
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </Card>
        </div>
      </main>
      
      <footer className="text-center py-8 px-6 text-text-tertiary text-sm border-t border-border-light mt-12">
        <p>Potenciado por <strong className="text-text-secondary">IdentifiKte</strong></p>
      </footer>
    </div>
  );
}
