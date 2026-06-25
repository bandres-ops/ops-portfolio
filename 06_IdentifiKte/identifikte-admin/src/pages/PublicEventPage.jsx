import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowRight,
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
  normalizeRegistrationFormSchema,
  splitRegistrationPayload,
  evaluateFieldLogic,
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

const createEmptyFieldErrors = (schema) =>
  schema.fields.reduce((acc, field) => {
    acc[field.key] = '';
    return acc;
  }, {});

const mapIssuesToFieldErrors = (schema, issues = []) =>
  issues.reduce((acc, issue) => {
    const field = issue.path?.[0];
    if (field && field in acc && !acc[field]) {
      acc[field] = issue.message;
    }
    return acc;
  }, createEmptyFieldErrors(schema));

export default function PublicEventPage() {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formData, setFormData] = useState({});

  const schema = useMemo(
    () => normalizeRegistrationFormSchema(event?.registrationFormSchema),
    [event?.registrationFormSchema]
  );

  const validationSchema = useMemo(
    () => buildRegistrationFormValidationSchema(schema),
    [schema]
  );

  useEffect(() => {
    if (!event?.registrationFormSchema) {
      return;
    }

    const nextFormData = buildInitialRegistrationValues(event.registrationFormSchema);
    setFormData(nextFormData);
    setFieldErrors(createEmptyFieldErrors(schema));
  }, [event?.registrationFormSchema, schema]);

  useEffect(() => {
    let alive = true;

    const run = async () => {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get(`/api/public/events/${encodeURIComponent(slug)}`);
        if (!alive) return;
        setEvent(data?.data?.event || null);
      } catch (err) {
        if (!alive) return;
        setError(err.response?.data?.error?.message || 'No pudimos cargar el evento.');
        setEvent(null);
      } finally {
        if (alive) setLoading(false);
      }
    };

    run();

    return () => {
      alive = false;
    };
  }, [slug]);

  const handleChange = async (field, value) => {
    if (value instanceof File) {
      const formPayload = new FormData();
      formPayload.append('file', value);
      
      try {
        const { data } = await api.post(`/api/public/events/${encodeURIComponent(slug)}/upload`, formPayload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const fileUrl = data?.data?.url;
        if (fileUrl) {
          setFormData((current) => ({ ...current, [field]: fileUrl }));
          setFieldErrors((current) => ({ ...current, [field]: '' }));
          setFormError('');
        }
      } catch (err) {
        setFieldErrors((current) => ({ ...current, [field]: 'Error al subir el archivo.' }));
      }
      return;
    }

    setFormData((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
    setSuccessMessage('');
  };

  const handleSubmit = async (submissionEvent) => {
    submissionEvent.preventDefault();
    setFormError('');
    setSuccessMessage('');

    const parsed = validationSchema.safeParse(formData);
    if (!parsed.success) {
      setFieldErrors(mapIssuesToFieldErrors(schema, parsed.error.issues));
      setFormError('Revisa los campos marcados antes de continuar.');
      return;
    }

    setFieldErrors(createEmptyFieldErrors(schema));
    setSubmitting(true);

    try {
      const payload = splitRegistrationPayload(schema, parsed.data);

      const { data } = await api.post(
        `/api/public/events/${encodeURIComponent(slug)}/registrations`,
        payload
      );

      const createdRegistration = data?.data?.registration;
      const checkoutUrl = data?.data?.checkout?.checkoutUrl;

      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }

      setSuccessMessage(
        createdRegistration
          ? `Inscripcion registrada. Te esperamos con el email ${createdRegistration.email}.`
          : 'Inscripcion registrada correctamente.'
      );
      setFormData(buildInitialRegistrationValues(schema));
      await api.get(`/api/public/events/${encodeURIComponent(slug)}`).then(({ data: nextData }) => {
        setEvent(nextData?.data?.event || null);
      });
    } catch (err) {
      const details = err.response?.data?.error?.details;
      if (Array.isArray(details) && details.length > 0) {
        setFieldErrors(mapIssuesToFieldErrors(schema, details));
      }
      setFormError(err.response?.data?.error?.message || 'No pudimos registrar la inscripcion.');
    } finally {
      setSubmitting(false);
    }
  };

  const priceLabel = event ? currencyFormatter.format(Number(event.price || 0)) : '$0';
  const availableSpots = Number(event?.availableSpots || 0);
  const isSoldOut = event && availableSpots <= 0;
  const isFinished = event?.status === 'finished';
  const publicStatusLabel = isFinished
    ? 'Evento Finalizado'
    : isSoldOut
      ? 'Cupos agotados'
      : `${availableSpots} lugares disponibles`;
  const publicStatusCaption = isFinished
    ? 'Este evento ya finalizo. Puedes consultar la informacion, pero las inscripciones estan cerradas.'
    : isSoldOut
      ? 'La inscripcion quedo cerrada porque ya no hay cupos.'
      : 'Completa el formulario para reservar tu lugar.';

  return (
    <main className="public-event-shell">
      <section className="public-event-hero">
        <div className="hero-glow hero-glow-a" />
        <div className="hero-glow hero-glow-b" />

        <div className="public-event-copy">
          <div className="eyebrow">
            <Sparkles size={14} />
            Inscripcion publica
          </div>

          {loading ? (
            <div className="hero-skeleton">
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line skeleton-subtitle" />
              <div className="skeleton-line skeleton-subtitle short" />
            </div>
          ) : error ? (
            <>
              <h1 className="public-event-title">No encontramos este evento</h1>
              <p className="public-event-description">{error}</p>
            </>
          ) : (
            <>
              <h1 className="public-event-title">{event?.name}</h1>
              <p className="public-event-description">
                {event?.description || 'Sin descripcion publicada todavia.'}
              </p>
            </>
          )}

          <div className="public-event-actions">
            <div className={`public-event-badge ${isFinished ? 'public-event-badge-finished' : ''}`}>
              {publicStatusLabel}
            </div>
            <span className="cta-caption">
              {publicStatusCaption}
            </span>
          </div>
        </div>

        <div className="public-event-panel card">
          <div className="panel-chip">Resumen</div>
          <div className="panel-grid">
            <article className="panel-stat">
              <CalendarDays size={18} />
              <div>
                <span>Fecha</span>
                <strong>{loading || !event ? '—' : formatDateRange(event.startDate, event.endDate)}</strong>
              </div>
            </article>

            <article className="panel-stat">
              <MapPin size={18} />
              <div>
                <span>Ubicacion</span>
                <strong>{loading || !event ? '—' : formatLocation(event.location)}</strong>
              </div>
            </article>

            <article className="panel-stat">
              <BadgeDollarSign size={18} />
              <div>
                <span>Precio</span>
                <strong>{loading || !event ? '—' : priceLabel}</strong>
              </div>
            </article>

            <article className={`panel-stat ${isSoldOut ? 'stat-alert' : ''}`}>
              <Users size={18} />
              <div>
                <span>Cupos disponibles</span>
                <strong>
                  {loading || !event ? '—' : `${availableSpots} ${availableSpots === 1 ? 'lugar' : 'lugares'}`}
                </strong>
              </div>
            </article>
          </div>
        </div>
      </section>

      {!loading && event && (
        <section className="public-event-details">
          <article className="detail-card card">
            <div className="detail-header">
              <Ticket size={18} />
              <h2>Informacion del evento</h2>
            </div>
            <div className="detail-list">
              <div className="detail-row">
                <span>Nombre</span>
                <strong>{event.name}</strong>
              </div>
              <div className="detail-row">
                <span>Descripcion</span>
                <strong>{event.description || 'Sin descripcion publicada todavia.'}</strong>
              </div>
              <div className="detail-row">
                <span>Fecha</span>
                <strong>{formatDateRange(event.startDate, event.endDate)}</strong>
              </div>
              <div className="detail-row">
                <span>Ubicacion</span>
                <strong>{formatLocation(event.location)}</strong>
              </div>
              <div className="detail-row">
                <span>Precio</span>
                <strong>{priceLabel}</strong>
              </div>
              <div className="detail-row">
                <span>Cupos disponibles</span>
                <strong>{availableSpots}</strong>
              </div>
            </div>
          </article>
        </section>
      )}

      {!loading && event && !isFinished && (
        <section className="public-event-details">
          <article className="registration-card card">
            <div className="detail-header">
              <ArrowRight size={18} />
              <h2>{schema.title || 'Formulario de inscripcion'}</h2>
            </div>

            {schema.description ? <p className="registration-intro">{schema.description}</p> : null}

            {isSoldOut ? (
              <div className="registration-banner registration-banner-warn">
                <AlertCircle size={16} />
                No quedan cupos disponibles para este evento.
              </div>
            ) : (
              <div className="registration-banner registration-banner-info">
                <CheckCircle2 size={16} />
                Tu inscripcion quedara guardada y, si requiere pago, te enviaremos al checkout de Mercado Pago.
              </div>
            )}

            <form className="registration-form" onSubmit={handleSubmit}>
              <div className="form-grid">
                {schema.fields
                  .filter((field) => evaluateFieldLogic(field.logic, formData))
                  .map((field) => (
                  <RegistrationField
                    key={field.id || field.key}
                    field={field}
                    value={formData[field.key]}
                    error={fieldErrors[field.key]}
                    onChange={handleChange}
                    disabled={submitting || loading || isSoldOut}
                  />
                ))}
              </div>

              {formError && !Object.values(fieldErrors).some(Boolean) && (
                <div className="registration-banner registration-banner-warn">{formError}</div>
              )}

              {successMessage && (
                <div className="registration-banner registration-banner-success">
                  <CheckCircle2 size={16} />
                  {successMessage}
                </div>
              )}

              <div className="form-actions">
                <button
                  type="submit"
                  className="btn-primary public-cta"
                  disabled={submitting || loading || isSoldOut}
                >
                  {submitting ? 'Enviando inscripcion...' : schema.submitLabel || 'Enviar inscripcion'}
                  <ArrowRight size={16} />
                </button>
                <span className="cta-caption">
                  Guardamos tus datos en la base con estado <strong>pending</strong>.
                </span>
              </div>
            </form>
          </article>
        </section>
      )}

      {!loading && event && isFinished && (
        <section className="public-event-details">
          <article className="registration-card card">
            <div className="detail-header">
              <CheckCircle2 size={18} />
              <h2>Inscripciones cerradas</h2>
            </div>

            <div className="registration-banner registration-banner-warn">
              <AlertCircle size={16} />
              Este evento ya finalizo. Puedes leer la informacion publica, pero no se admiten nuevas inscripciones.
            </div>

            <p className="registration-intro">
              Si necesitas consultar datos del evento, el contenido publico sigue disponible en esta pagina.
            </p>
          </article>
        </section>
      )}

      {loading && (
        <div className="loading-banner">
          <Loader2 size={18} className="spinner" />
          Cargando evento...
        </div>
      )}
    </main>
  );
}
