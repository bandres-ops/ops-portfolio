import { useEffect, useMemo, useState } from 'react';
import { X, Loader2, AlertCircle } from 'lucide-react';
import api from '../../services/api';

const initialForm = {
  name: '',
  description: '',
  startDate: '',
  endDate: '',
  location: '',
  capacity: '',
  price: '',
  status: 'draft',
  adminId: '',
};

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador' },
  { value: 'active', label: 'Activo' },
  { value: 'finished', label: 'Finalizado' },
  { value: 'archived', label: 'Archivado' },
];

const normalizeAdminOptions = (events = []) => {
  const seen = new Map();

  events.forEach((event) => {
    if (!event?.admin?.id || seen.has(event.admin.id)) return;
    seen.set(event.admin.id, {
      id: event.admin.id,
      name: event.admin.name || event.admin.email || 'Administrador',
      email: event.admin.email || '',
    });
  });

  return [...seen.values()];
};

function validate(values) {
  const errors = {};

  if (!values.name.trim()) errors.name = 'El nombre es obligatorio.';
  if (!values.startDate) errors.startDate = 'La fecha de inicio es obligatoria.';
  if (!values.endDate) errors.endDate = 'La fecha de fin es obligatoria.';
  if (!values.location.trim()) errors.location = 'La ubicación es obligatoria.';
  if (!values.capacity.trim()) errors.capacity = 'La capacidad es obligatoria.';
  if (!values.price.trim()) errors.price = 'El precio es obligatorio.';
  if (!values.status) errors.status = 'El estado es obligatorio.';
  if (!values.adminId) errors.adminId = 'Debes seleccionar un administrador.';

  const capacity = Number(values.capacity);
  if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
    errors.capacity = 'La capacidad debe ser un número entero mayor a 0.';
  }

  const price = Number(values.price);
  if (values.price && (Number.isNaN(price) || price < 0)) {
    errors.price = 'El precio debe ser un número mayor o igual a 0.';
  }

  if (values.startDate && values.endDate) {
    const start = new Date(values.startDate);
    const end = new Date(values.endDate);

    if (Number.isNaN(start.getTime())) {
      errors.startDate = 'La fecha de inicio no es válida.';
    }

    if (Number.isNaN(end.getTime())) {
      errors.endDate = 'La fecha de fin no es válida.';
    }

    if (!errors.startDate && !errors.endDate && end <= start) {
      errors.endDate = 'La fecha de fin debe ser posterior a la de inicio.';
    }
  }

  return errors;
}

export default function CreateEventModal({ open, onClose, onCreated, events = [] }) {
  const adminOptions = useMemo(() => normalizeAdminOptions(events), [events]);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    setForm((current) => ({
      ...initialForm,
      status: current.status || 'draft',
      adminId: current.adminId || adminOptions[0]?.id || '',
    }));
    setErrors({});
    setSubmitError('');
  }, [open, adminOptions]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, loading, onClose]);

  if (!open) return null;

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');

    const nextErrors = validate(form);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        dates: {
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        },
        location: {
          address: form.location.trim(),
        },
        settings: {
          capacity: Number(form.capacity),
          price: Number(form.price),
        },
        adminId: form.adminId,
      };

      const { data } = await api.post('/api/superadmin/events', payload);
      const createdEvent = data?.data?.event;

      if (createdEvent?.id && form.status !== 'active') {
        await api.patch(`/api/superadmin/events/${createdEvent.id}`, {
          status: form.status,
        });
      }

      onCreated?.();
      onClose();
    } catch (err) {
      setSubmitError(
        err.response?.data?.error?.message ||
        'No se pudo crear el evento. Revisá los datos e intentá de nuevo.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal-card card event-modal" role="dialog" aria-modal="true" aria-labelledby="create-event-title">
        <div className="modal-header">
          <div>
            <h2 id="create-event-title" className="modal-title">Crear Evento</h2>
            <p className="modal-subtitle">Completá los datos para publicar un nuevo evento desde SuperAdmin.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {!adminOptions.length && (
          <div className="modal-alert">
            <AlertCircle size={16} />
            <span>No hay administradores detectados en la lista actual. Cargá eventos con admin asociado antes de crear uno nuevo.</span>
          </div>
        )}

        {submitError && <div className="modal-error">{submitError}</div>}

        <form className="event-form" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-group form-span-2">
              <label htmlFor="event-name">Nombre</label>
              <input id="event-name" className="input-field" value={form.name} onChange={handleChange('name')} placeholder="Nombre del evento" />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-description">Descripción</label>
              <textarea id="event-description" className="input-field event-textarea" value={form.description} onChange={handleChange('description')} placeholder="Breve descripción del evento" rows={4} />
              {errors.description && <span className="field-error">{errors.description}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-start">Fecha inicio</label>
              <input id="event-start" type="datetime-local" className="input-field" value={form.startDate} onChange={handleChange('startDate')} />
              {errors.startDate && <span className="field-error">{errors.startDate}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-end">Fecha fin</label>
              <input id="event-end" type="datetime-local" className="input-field" value={form.endDate} onChange={handleChange('endDate')} />
              {errors.endDate && <span className="field-error">{errors.endDate}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-location">Ubicación</label>
              <input id="event-location" className="input-field" value={form.location} onChange={handleChange('location')} placeholder="Dirección, ciudad o lugar" />
              {errors.location && <span className="field-error">{errors.location}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-capacity">Capacidad</label>
              <input id="event-capacity" type="number" min="1" step="1" className="input-field" value={form.capacity} onChange={handleChange('capacity')} placeholder="0" />
              {errors.capacity && <span className="field-error">{errors.capacity}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-price">Precio</label>
              <input id="event-price" type="number" min="0" step="0.01" className="input-field" value={form.price} onChange={handleChange('price')} placeholder="0.00" />
              {errors.price && <span className="field-error">{errors.price}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-status">Estado</label>
              <select id="event-status" className="input-field" value={form.status} onChange={handleChange('status')}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {errors.status && <span className="field-error">{errors.status}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-admin">Administrador responsable</label>
              <select id="event-admin" className="input-field" value={form.adminId} onChange={handleChange('adminId')} disabled={!adminOptions.length}>
                <option value="">Seleccionar admin</option>
                {adminOptions.map((admin) => (
                  <option key={admin.id} value={admin.id}>{admin.name}</option>
                ))}
              </select>
              {errors.adminId && <span className="field-error">{errors.adminId}</span>}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary modal-submit" disabled={loading || !adminOptions.length}>
              {loading ? <Loader2 size={16} className="spinner" /> : null}
              {loading ? 'Creando...' : 'Crear evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
