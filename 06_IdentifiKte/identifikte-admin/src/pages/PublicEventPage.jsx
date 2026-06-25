import { useEffect, useMemo, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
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
import './PublicEventPage.css';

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
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  
  const [formData, setFormData] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [sectionHistory, setSectionHistory] = useState([]); // to go back

  const topRef = useRef(null);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const { data } = await api.get(`/api/public/events/${slug}`);
        setEvent(data?.data?.event);
      } catch (err) {
        setError(err.response?.data?.error?.message || 'Error al cargar el evento.');
      } finally {
        setLoading(false);
      }
    };

    fetchEvent();
  }, [slug]);

  const schema = useMemo(() => {
    if (!event?.registrationFormSchema) return null;
    return normalizeSectionedSchema(event.registrationFormSchema);
  }, [event?.registrationFormSchema]);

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
      setFormData(buildInitialRegistrationValues(schema));
      setFieldErrors(createEmptyFieldErrors(allInputFields));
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
      
      const formDataToSend = new FormData();
      formDataToSend.append('event_id', event.id);
      formDataToSend.append('full_name', payload.full_name);
      formDataToSend.append('email', payload.email);
      formDataToSend.append('phone', payload.phone);
      formDataToSend.append('ticket_type', payload.ticket_type);
      
      // We must serialize additional_data without the files first
      const files = {};
      const serializableAdditionalData = {};
      
      for (const [key, value] of Object.entries(payload.additional_data)) {
        if (value instanceof File) {
          files[key] = value;
          serializableAdditionalData[key] = value.name; // Keep name as string in JSON
        } else {
          serializableAdditionalData[key] = value;
        }
      }

      formDataToSend.append('additional_data', JSON.stringify(serializableAdditionalData));

      // Append files with field key
      for (const [key, file] of Object.entries(files)) {
        formDataToSend.append(key, file);
      }

      const { data } = await api.post(`/api/public/events/${event.slug}/registrations`, formDataToSend, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setSuccessMessage(data?.data?.message || '¡Tu inscripción ha sido confirmada!');
      scrollToTop();
    } catch (err) {
      if (err.response?.data?.error?.details) {
        setFieldErrors(mapIssuesToFieldErrors(allInputFields, err.response.data.error.details));
        setFormError('Por favor revisa los campos en rojo.');
      } else {
        setFormError(err.response?.data?.error?.message || 'Ocurrió un error al procesar tu inscripción.');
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
      <div className="public-page-loading">
        <Loader2 size={32} className="spinner" />
        <p>Cargando información del evento...</p>
      </div>
    );
  }

  if (error || !event || !schema) {
    return (
      <div className="public-page-error">
        <AlertCircle size={48} className="error-icon" />
        <h1>Ups, algo salió mal</h1>
        <p>{error || 'El evento no existe o no está disponible.'}</p>
        <a href="/" className="btn-primary">Volver al inicio</a>
      </div>
    );
  }

  const { name: title, description, startDate, endDate, location, capacity, coverUrl } = event;
  const isSoldOut = capacity !== null && capacity <= 0;
  
  const currentSection = schema.sections[currentSectionIndex];
  const isLastStep = evaluateSectionNavigation(currentSection.navigation, formData) === 'submit';
  
  const basePrice = Number(event.price || 0);
  const calculatedAdditions = calculateTotal(schema, formData);
  const totalAmount = basePrice + calculatedAdditions;

  return (
    <div className="public-page" ref={topRef}>
      <header className="public-header">
        <div className="public-header-content">
          <div className="public-logo">
            <Sparkles size={24} className="text-blue-600" />
            <span className="font-bold text-xl tracking-tight ml-2">IdentifiKte</span>
          </div>
        </div>
      </header>

      <main className="public-main">
        {coverUrl && (
          <div className="public-cover">
            <img src={coverUrl} alt={`Portada de ${title}`} />
          </div>
        )}

        <div className="public-content">
          <div className="public-event-info card">
            {isSoldOut && (
              <div className="public-sold-out-badge">
                Agotado
              </div>
            )}
            
            <h1 className="public-title">{title}</h1>
            {description && <p className="public-description">{description}</p>}

            <div className="public-details-grid">
              <div className="public-detail-item">
                <CalendarDays size={20} className="detail-icon" />
                <div>
                  <span className="detail-label">Fecha y hora</span>
                  <span className="detail-value">{formatDateRange(startDate, endDate)}</span>
                </div>
              </div>

              <div className="public-detail-item">
                <MapPin size={20} className="detail-icon" />
                <div>
                  <span className="detail-label">Ubicación</span>
                  <span className="detail-value">{formatLocation(location)}</span>
                </div>
              </div>

              <div className="public-detail-item">
                <Users size={20} className="detail-icon" />
                <div>
                  <span className="detail-label">Capacidad</span>
                  <span className="detail-value">
                    {capacity === null ? 'Ilimitada' : capacity === 0 ? 'Sin lugares' : `${capacity} lugares disponibles`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="public-registration-card card" id="registro">
            {successMessage ? (
              <div className="public-success">
                <CheckCircle2 size={64} className="success-icon" />
                <h2>¡Inscripción Exitosa!</h2>
                <p>{successMessage}</p>
                <div className="success-ticket">
                  <Ticket size={24} />
                  <span>Te enviamos un correo con los detalles de tu entrada.</span>
                </div>
              </div>
            ) : isSoldOut ? (
              <div className="public-sold-out-message">
                <h2>Lo sentimos, las entradas están agotadas</h2>
                <p>No quedan lugares disponibles para este evento en este momento.</p>
              </div>
            ) : (
              <div className="public-form-container">
                <div className="public-form-header">
                  <h2>{schema.title}</h2>
                  {schema.description && <p>{schema.description}</p>}
                </div>

                {schema.sections.length > 1 && (
                  <div className="public-form-progress">
                    Paso {sectionHistory.length + 1}
                  </div>
                )}

                {formError && (
                  <div className="public-form-alert error">
                    <AlertCircle size={18} />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleNext} className="public-form">
                  {currentSection.title && <h3 className="public-section-title">{currentSection.title}</h3>}
                  {currentSection.description && <p className="public-section-desc">{currentSection.description}</p>}

                  <div className="public-fields-grid">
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
                    <div className="public-payment-info card" style={{ marginTop: '24px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', color: '#0f172a' }}>
                        <BadgeDollarSign size={20} className="text-green-600" />
                        Instrucciones de Pago
                      </h4>
                      <p style={{ whiteSpace: 'pre-wrap', color: '#334155', fontSize: '0.95rem' }}>{schema.paymentInfo}</p>
                    </div>
                  )}

                  <div className="public-form-actions">
                    {sectionHistory.length > 0 && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleBack}
                        disabled={submitting}
                      >
                        <ArrowLeft size={18} />
                        Atrás
                      </button>
                    )}
                    
                    <button
                      type="submit"
                      className="btn-primary btn-lg"
                      disabled={submitting}
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={18} className="spinner" />
                          Procesando...
                        </>
                      ) : isLastStep ? (
                        <>
                          {schema.submitLabel || 'Completar registro'}
                          {totalAmount > 0 && ` (${currencyFormatter.format(totalAmount)})`}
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
            )}
          </div>
        </div>
      </main>
      
      <footer className="public-footer">
        <p>Potenciado por <strong>IdentifiKte</strong></p>
      </footer>
    </div>
  );
}
