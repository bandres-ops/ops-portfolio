import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador' },
  { value: 'active', label: 'Activo' },
  { value: 'finished', label: 'Finalizado' },
  { value: 'archived', label: 'Archivado' },
];

export default function EditEventModal({ open, onClose, onSaved, event }) {
  const { user } = useAuth();

  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    location: '',
    capacity: '',
    price: '',
    status: 'draft',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !event) return;

    // Formatear fechas para input datetime-local (YYYY-MM-DDThh:mm)
    const formatForInput = (isoString) => {
      if (!isoString) return '';
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return '';
      const tzoffset = date.getTimezoneOffset() * 60000; 
      return (new Date(date.getTime() - tzoffset)).toISOString().slice(0, 16);
    };

    setForm({
      name: event.name || '',
      description: event.description || '',
      startDate: formatForInput(event.dates?.startDate),
      endDate: formatForInput(event.dates?.endDate),
      location: typeof event.location === 'object' ? event.location.address || '' : event.location || '',
      capacity: event.settings?.capacity?.toString() || '',
      price: event.settings?.price?.toString() || '',
      status: event.status || 'draft',
    });
    setErrors({});
    setSubmitError('');
  }, [open, event]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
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

  if (!open || !event) return null;

  function validate(values) {
    const nextErrors = {};
    if (!values.name.trim()) nextErrors.name = 'El nombre es obligatorio.';
    if (!values.startDate) nextErrors.startDate = 'La fecha de inicio es obligatoria.';
    if (!values.endDate) nextErrors.endDate = 'La fecha de fin es obligatoria.';
    if (!values.location.trim()) nextErrors.location = 'La ubicacion es obligatoria.';
    if (!values.capacity.trim()) nextErrors.capacity = 'La capacidad es obligatoria.';
    if (!values.price.trim()) nextErrors.price = 'El precio es obligatorio.';
    if (!values.status) nextErrors.status = 'El estado es obligatorio.';

    const capacity = Number(values.capacity);
    if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
      nextErrors.capacity = 'La capacidad debe ser un numero entero mayor a 0.';
    }

    const price = Number(values.price);
    if (values.price && (Number.isNaN(price) || price < 0)) {
      nextErrors.price = 'El precio debe ser un numero mayor o igual a 0.';
    }

    if (values.startDate && values.endDate) {
      const start = new Date(values.startDate);
      const end = new Date(values.endDate);
      if (Number.isNaN(start.getTime())) nextErrors.startDate = 'La fecha de inicio no es valida.';
      if (Number.isNaN(end.getTime())) nextErrors.endDate = 'La fecha de fin no es valida.';
      if (!nextErrors.startDate && !nextErrors.endDate && end <= start) {
        nextErrors.endDate = 'La fecha de fin debe ser posterior a la de inicio.';
      }
    }
    return nextErrors;
  }

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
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
          ...event.settings, // Preserve other settings
          capacity: Number(form.capacity),
          price: Number(form.price),
        },
        status: form.status,
      };

      await api.patch(`/api/superadmin/events/${event.id}`, payload);

      onSaved?.();
      toast.success(`Evento actualizado exitosamente.`);
      onClose();
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No se pudo actualizar el evento.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal-card card event-modal" role="dialog" aria-modal="true" aria-labelledby="edit-event-title">
        <div className="modal-header">
          <div>
            <h2 id="edit-event-title" className="modal-title">Editar Evento</h2>
            <p className="modal-subtitle">Modificá los datos generales del evento.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {submitError && <div className="modal-error"><AlertCircle size={16} />{submitError}</div>}

        <form className="event-form" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-group form-span-2">
              <label htmlFor="event-edit-name">Nombre</label>
              <input
                id="event-edit-name"
                className="input-field"
                value={form.name}
                onChange={handleChange('name')}
                placeholder="Nombre del evento"
              />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-edit-description">Descripción</label>
              <textarea
                id="event-edit-description"
                className="input-field event-textarea"
                value={form.description}
                onChange={handleChange('description')}
                placeholder="Breve descripción del evento"
                rows={4}
              />
              {errors.description && <span className="field-error">{errors.description}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-edit-start">Fecha inicio</label>
              <input
                id="event-edit-start"
                type="datetime-local"
                className="input-field"
                value={form.startDate}
                onChange={handleChange('startDate')}
              />
              {errors.startDate && <span className="field-error">{errors.startDate}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-edit-end">Fecha fin</label>
              <input
                id="event-edit-end"
                type="datetime-local"
                className="input-field"
                value={form.endDate}
                onChange={handleChange('endDate')}
              />
              {errors.endDate && <span className="field-error">{errors.endDate}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-edit-location">Ubicación</label>
              <input
                id="event-edit-location"
                className="input-field"
                value={form.location}
                onChange={handleChange('location')}
                placeholder="Dirección, ciudad o lugar"
              />
              {errors.location && <span className="field-error">{errors.location}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-edit-capacity">Capacidad</label>
              <input
                id="event-edit-capacity"
                type="number"
                min="1"
                step="1"
                className="input-field"
                value={form.capacity}
                onChange={handleChange('capacity')}
                placeholder="0"
              />
              {errors.capacity && <span className="field-error">{errors.capacity}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-edit-price">Precio</label>
              <input
                id="event-edit-price"
                type="number"
                min="0"
                step="0.01"
                className="input-field"
                value={form.price}
                onChange={handleChange('price')}
                placeholder="0.00"
              />
              {errors.price && <span className="field-error">{errors.price}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-edit-status">Estado</label>
              <select id="event-edit-status" className="input-field" value={form.status} onChange={handleChange('status')}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.status && <span className="field-error">{errors.status}</span>}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary modal-submit" disabled={loading}>
              {loading ? <Loader2 size={16} className="spinner" /> : null}
              {loading ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
