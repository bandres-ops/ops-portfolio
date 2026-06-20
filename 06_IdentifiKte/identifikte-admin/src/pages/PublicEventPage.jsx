import { useEffect, useState } from 'react';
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
import { publicRegistrationFormSchema } from '../validation/publicRegistrationSchema';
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

const initialFormState = {
  full_name: '',
  email: '',
  phone: '',
  ticket_type: 'General',
  additional_data: '',
};

const initialFieldErrors = {
  full_name: '',
  email: '',
  phone: '',
  ticket_type: '',
  additional_data: '',
};

const formatLocation = (location) => {
  if (!location) return 'Ubicación a confirmar';
  if (typeof location === 'string') return location;
  if (typeof location !== 'object') return 'Ubicación a confirmar';

  const parts = [location.address, location.city, location.state, location.country].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return location.name || 'Ubicación a confirmar';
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

const mapIssuesToFieldErrors = (issues = []) =>
  issues.reduce((acc, issue) => {
    const field = issue.path?.[0];
    if (field && !acc[field]) {
      acc[field] = issue.message;
    }
    return acc;
  }, { ...initialFieldErrors });

export default function PublicEventPage() {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState(initialFieldErrors);
  const [formData, setFormData] = useState(initialFormState);

  const loadEvent = async () => {
    setLoading(true);
    setError('');

    try {
      const { data } = await api.get(`/api/public/events/${encodeURIComponent(slug)}`);
      setEvent(data?.data?.event || null);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos cargar el evento.');
      setEvent(null);
    } finally {
      setLoading(false);
    }
  };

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

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setFormData((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
    setSuccessMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setSuccessMessage('');

    const parsed = publicRegistrationFormSchema.safeParse(formData);
    if (!parsed.success) {
      setFieldErrors(mapIssuesToFieldErrors(parsed.error.issues));
      setFormError('Revisá los campos marcados antes de continuar.');
      return;
    }

    setFieldErrors(initialFieldErrors);
    setSubmitting(true);

    try {
      const payload = {
        full_name: parsed.data.full_name,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        ticket_type: parsed.data.ticket_type,
        additional_data: parsed.data.additional_data
          ? { notes: parsed.data.additional_data }
          : {},
      };

      const { data } = await api.post(
        `/api/public/events/${encodeURIComponent(slug)}/registrations`,
        payload
      );

      const createdRegistration = data?.data?.registration;
      setSuccessMessage(
        createdRegistration
          ? `Inscripción registrada. Te esperamos con el email ${createdRegistration.email}.`
          : 'Inscripción registrada correctamente.'
      );
      setFormData(initialFormState);
      await loadEvent();
    } catch (err) {
      const details = err.response?.data?.error?.details;
      if (Array.isArray(details) && details.length > 0) {
        setFieldErrors(mapIssuesToFieldErrors(details));
        setFormError(err.response?.data?.error?.message || 'No pudimos registrar la inscripción.');
      } else {
        setFormError(err.response?.data?.error?.message || 'No pudimos registrar la inscripción.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const priceLabel = event ? currencyFormatter.format(Number(event.price || 0)) : '$0';
  const availableSpots = Number(event?.availableSpots || 0);
  const isSoldOut = event && availableSpots <= 0;

  return (
    <main className="public-event-shell">
      <section className="public-event-hero">
        <div className="hero-glow hero-glow-a" />
        <div className="hero-glow hero-glow-b" />

        <div className="public-event-copy">
          <div className="eyebrow">
            <Sparkles size={14} />
            Inscripción pública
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
                {event?.description || 'Sin descripción publicada todavía.'}
              </p>
            </>
          )}

          <div className="public-event-actions">
            <div className="public-event-badge">
              {isSoldOut ? 'Cupos agotados' : `${availableSpots} lugares disponibles`}
            </div>
            <span className="cta-caption">
              {isSoldOut
                ? 'La inscripción quedó cerrada porque ya no hay cupos.'
                : 'Completá el formulario para reservar tu lugar.'}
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
                <span>Ubicación</span>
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
              <h2>Información del evento</h2>
            </div>
            <div className="detail-list">
              <div className="detail-row">
                <span>Nombre</span>
                <strong>{event.name}</strong>
              </div>
              <div className="detail-row">
                <span>Descripción</span>
                <strong>{event.description || 'Sin descripción publicada todavía.'}</strong>
              </div>
              <div className="detail-row">
                <span>Fecha</span>
                <strong>{formatDateRange(event.startDate, event.endDate)}</strong>
              </div>
              <div className="detail-row">
                <span>Ubicación</span>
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

      {!loading && event && (
        <section className="public-event-details">
          <article className="registration-card card">
            <div className="detail-header">
              <ArrowRight size={18} />
              <h2>Formulario de inscripción</h2>
            </div>

            {isSoldOut ? (
              <div className="registration-banner registration-banner-warn">
                <AlertCircle size={16} />
                No quedan cupos disponibles para este evento.
              </div>
            ) : (
              <div className="registration-banner registration-banner-info">
                <CheckCircle2 size={16} />
                Tu inscripción quedará guardada con estado inicial <strong>pending</strong>.
              </div>
            )}

            <form className="registration-form" onSubmit={handleSubmit}>
              <div className="form-grid">
                <label className="form-field">
                  <span>Nombre completo</span>
                  <input
                    type="text"
                    className={`input-field ${fieldErrors.full_name ? 'input-error' : ''}`}
                    value={formData.full_name}
                    onChange={handleChange('full_name')}
                    placeholder="Tu nombre y apellido"
                    autoComplete="name"
                    required
                  />
                  {fieldErrors.full_name && <small>{fieldErrors.full_name}</small>}
                </label>

                <label className="form-field">
                  <span>Email</span>
                  <input
                    type="email"
                    className={`input-field ${fieldErrors.email ? 'input-error' : ''}`}
                    value={formData.email}
                    onChange={handleChange('email')}
                    placeholder="tu@email.com"
                    autoComplete="email"
                    required
                  />
                  {fieldErrors.email && <small>{fieldErrors.email}</small>}
                </label>

                <label className="form-field">
                  <span>Teléfono</span>
                  <input
                    type="tel"
                    className={`input-field ${fieldErrors.phone ? 'input-error' : ''}`}
                    value={formData.phone}
                    onChange={handleChange('phone')}
                    placeholder="+54 11 1234 5678"
                    autoComplete="tel"
                    required
                  />
                  {fieldErrors.phone && <small>{fieldErrors.phone}</small>}
                </label>

                <label className="form-field">
                  <span>Tipo de entrada</span>
                  <input
                    type="text"
                    className={`input-field ${fieldErrors.ticket_type ? 'input-error' : ''}`}
                    value={formData.ticket_type}
                    onChange={handleChange('ticket_type')}
                    placeholder="General"
                    required
                  />
                  {fieldErrors.ticket_type && <small>{fieldErrors.ticket_type}</small>}
                </label>
              </div>

              <label className="form-field form-field-full">
                <span>Datos adicionales</span>
                <textarea
                  className={`input-field input-textarea ${fieldErrors.additional_data ? 'input-error' : ''}`}
                  value={formData.additional_data}
                  onChange={handleChange('additional_data')}
                  placeholder="Información extra, restricciones alimentarias, empresa, acompañantes..."
                  rows={4}
                />
                {fieldErrors.additional_data && <small>{fieldErrors.additional_data}</small>}
              </label>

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
                  {submitting ? 'Enviando inscripción...' : 'Enviar inscripción'}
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

      {loading && (
        <div className="loading-banner">
          <Loader2 size={18} className="spinner" />
          Cargando evento...
        </div>
      )}
    </main>
  );
}
