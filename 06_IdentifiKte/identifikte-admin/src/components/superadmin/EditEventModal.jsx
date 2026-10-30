import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { DateTimeInput } from '../../components/ui/DateTimeInput';
import { Button } from '../../components/ui/Button';
import EventTicketTypesEditor from '../events/EventTicketTypesEditor';
import { PRICE_MODES } from '../../utils/ticketPricing';
import { COLLECTION_METHODS, getEstimateMethod, resolveTicketQuantities } from '../../utils/eventPricingEstimate';
import { usePricingContext } from '../../hooks/usePricingContext';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador' },
  { value: 'active', label: 'Activo' },
  { value: 'finished', label: 'Finalizado' },
  { value: 'archived', label: 'Archivado' },
];

export default function EditEventModal({ open, onClose, onSaved, event }) {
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
    registration_mode: 'custom',
    ticket_pricing_mode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE,
  });
  const [tickets, setTickets] = useState([]);
  const [ticketErrors, setTicketErrors] = useState({});
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [collectionMethod, setCollectionMethod] = useState(COLLECTION_METHODS.TRANSFER);
  const pricing = usePricingContext({ enabled: open && Boolean(event?.id), eventId: event?.id });
  const resolvedTickets = resolveTicketQuantities(tickets, form.capacity);

  useEffect(() => {
    if (!open || !event) return;

    setCollectionMethod(getEstimateMethod(event.settings));
    setForm({
      name: event.name || '',
      description: event.description || '',
      startDate: event.dates?.startDate || '',
      endDate: event.dates?.endDate || '',
      location: typeof event.location === 'object' ? event.location.address || '' : event.location || '',
      capacity: event.settings?.capacity?.toString() || '',
      price: event.settings?.price?.toString() || '',
      status: event.status || 'draft',
      registration_mode: event.registrationMode || event.registration_mode || 'custom',
      ticket_pricing_mode: event.settings?.ticket_pricing_mode || PRICE_MODES.BASE_PLUS_PLATFORM_FEE,
    });
    setTickets(Array.isArray(event.settings?.ticket_types) && event.settings.ticket_types.length
      ? event.settings.ticket_types
      : [{ id: 'ticket-legacy', name: 'General', description: '', quantity: event.settings?.capacity?.toString() || '', price: event.settings?.price?.toString() || '', pricing_mode: event.settings?.ticket_pricing_mode || PRICE_MODES.BASE_PLUS_PLATFORM_FEE, active: true }]);
    setErrors({});
    setSubmitError('');
  }, [open, event]);

  if (!open || !event) return null;

  function validate(values) {
    const nextErrors = {};
    if (!values.name.trim()) nextErrors.name = 'El nombre es obligatorio.';
    if (!values.startDate) nextErrors.startDate = 'La fecha de inicio es obligatoria.';
    if (!values.endDate) nextErrors.endDate = 'La fecha de fin es obligatoria.';
    if (!values.location.trim()) nextErrors.location = 'La ubicacion es obligatoria.';
    if (!values.capacity.trim()) nextErrors.capacity = 'La capacidad es obligatoria.';
    if (!values.status) nextErrors.status = 'El estado es obligatorio.';
    if (!values.registration_mode) nextErrors.registration_mode = 'El modo de registro es obligatorio.';

    const capacity = Number(values.capacity);
    if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
      nextErrors.capacity = 'La capacidad debe ser un numero entero mayor a 0.';
    }

    const activeTickets = resolvedTickets.filter((ticket) => ticket.active !== false);
    const invalid = {};
    activeTickets.forEach((ticket) => {
      const price = Number(ticket.price);
      if (!ticket.name?.trim() || ticket.quantity === '' || ticket.quantity == null || !Number.isInteger(Number(ticket.quantity)) || Number(ticket.quantity) < 0 || !Number.isFinite(price) || price < 0 || price > 100000000 || Math.abs(Math.round(price * 100) / 100 - price) >= 1e-8) invalid[ticket.id] = 'Completá nombre, cantidad entera y precio válido.';
    });
    if (!activeTickets.length) nextErrors.capacity = 'Debe quedar al menos una entrada activa.';
    if (new Set(activeTickets.map((ticket) => ticket.name.trim().toLowerCase())).size !== activeTickets.length) nextErrors.capacity = 'Los nombres de las entradas deben ser únicos.';
    if (resolvedTickets.reduce((sum, ticket) => sum + Number(ticket.quantity || 0), 0) > capacity) nextErrors.capacity = 'La suma de entradas supera la capacidad total.';
    if (Object.keys(invalid).length) nextErrors.capacity ||= 'Revisá los datos de las entradas.';
    setTicketErrors(invalid);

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
          startDate: form.startDate,
          endDate: form.endDate,
        },
        location: {
          address: form.location.trim(),
        },
        settings: {
          ...event.settings, // Preserve other settings
          capacity: Number(form.capacity),
          price: Number(resolvedTickets.find((ticket) => ticket.active !== false)?.price || 0),
          ticket_pricing_mode: resolvedTickets[0]?.pricing_mode || form.ticket_pricing_mode,
          ticket_types: resolvedTickets, pricing_estimate_method: collectionMethod,
        },
        status: form.status,
        registration_mode: form.registration_mode,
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
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title="Editar Evento"
      description="Modificá los datos generales del evento."
      className="max-w-3xl"
    >
      {submitError && (
        <div className="flex items-center gap-2 p-3 mb-4 text-sm text-danger bg-semantic-error/10 border border-semantic-error/20 rounded-md">
          <AlertCircle size={16} className="shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6 mt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-edit-name" className="text-sm font-medium text-text-primary">Nombre</label>
            <Input
              id="event-edit-name"
              value={form.name}
              onChange={handleChange('name')}
              placeholder="Nombre del evento"
              error={!!errors.name}
            />
            {errors.name && <span className="text-xs text-danger">{errors.name}</span>}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-edit-description" className="text-sm font-medium text-text-primary">Descripción</label>
            <textarea
              id="event-edit-description"
              className={`w-full px-3 py-2 text-sm bg-background border ${errors.description ? 'border-semantic-error focus:ring-semantic-error' : 'border-border focus:ring-brand-primary'} rounded-md focus:outline-none focus:ring-2 resize-y min-h-[110px]`}
              value={form.description}
              onChange={handleChange('description')}
              placeholder="Breve descripción del evento"
              rows={4}
            />
            {errors.description && <span className="text-xs text-danger">{errors.description}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-edit-start" className="text-sm font-medium text-text-primary">Fecha inicio</label>
            <DateTimeInput
              id="event-edit-start"
              value={form.startDate}
              onChange={handleChange('startDate')}
              error={!!errors.startDate}
            />
            {errors.startDate && <span className="text-xs text-danger">{errors.startDate}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-edit-end" className="text-sm font-medium text-text-primary">Fecha fin</label>
            <DateTimeInput
              id="event-edit-end"
              value={form.endDate}
              onChange={handleChange('endDate')}
              error={!!errors.endDate}
            />
            {errors.endDate && <span className="text-xs text-danger">{errors.endDate}</span>}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-edit-location" className="text-sm font-medium text-text-primary">Ubicación</label>
            <Input
              id="event-edit-location"
              value={form.location}
              onChange={handleChange('location')}
              placeholder="Dirección, ciudad o lugar"
              error={!!errors.location}
            />
            {errors.location && <span className="text-xs text-danger">{errors.location}</span>}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-sm font-medium text-text-primary">¿Qué información necesitás de tus asistentes?</label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className={`relative flex cursor-pointer rounded-lg border bg-surface-primary p-4 shadow-sm focus:outline-none ${form.registration_mode === 'quick' ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border'}`}>
                <input type="radio" name="registration_mode" value="quick" className="sr-only" checked={form.registration_mode === 'quick'} onChange={handleChange('registration_mode')} />
                <span className="flex flex-col">
                  <span className="block text-sm font-medium text-text-primary">Compra rápida</span>
                  <span className="mt-1 flex items-center text-xs text-text-secondary">Ideal para entradas simples. Datos mínimos.</span>
                </span>
              </label>
              
              <label className={`relative flex cursor-pointer rounded-lg border bg-surface-primary p-4 shadow-sm focus:outline-none ${form.registration_mode === 'basic' ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border'}`}>
                <input type="radio" name="registration_mode" value="basic" className="sr-only" checked={form.registration_mode === 'basic'} onChange={handleChange('registration_mode')} />
                <span className="flex flex-col">
                  <span className="block text-sm font-medium text-text-primary">Registro básico</span>
                  <span className="mt-1 flex items-center text-xs text-text-secondary">Solicita información estándar del asistente.</span>
                </span>
              </label>
              
              <label className={`relative flex cursor-pointer rounded-lg border bg-surface-primary p-4 shadow-sm focus:outline-none ${form.registration_mode === 'custom' ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border'}`}>
                <input type="radio" name="registration_mode" value="custom" className="sr-only" checked={form.registration_mode === 'custom'} onChange={handleChange('registration_mode')} />
                <span className="flex flex-col">
                  <span className="block text-sm font-medium text-text-primary">Formulario</span>
                  <span className="mt-1 flex items-center text-xs text-text-secondary">Constructor completo personalizable.</span>
                </span>
              </label>
            </div>
            {errors.registration_mode && <span className="text-xs text-danger">{errors.registration_mode}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-edit-capacity" className="text-sm font-medium text-text-primary">Capacidad</label>
            <Input
              id="event-edit-capacity"
              type="number"
              min="1"
              step="1"
              value={form.capacity}
              onChange={handleChange('capacity')}
              placeholder="0"
              error={!!errors.capacity}
            />
            {errors.capacity && <span className="text-xs text-danger">{errors.capacity}</span>}
          </div>

          <div className="md:col-span-2"><EventTicketTypesEditor tickets={tickets} onChange={setTickets} eventCapacity={form.capacity} onEventCapacityChange={(value) => setForm((current) => ({ ...current, capacity: value }))} feePercent={pricing.feePercent} tariffCatalog={pricing.tariffCatalog} pricingLoading={pricing.loading} pricingError={pricing.error} onRetryPricing={pricing.retry} planCode={pricing.planCode} collectionMethod={collectionMethod} onCollectionMethodChange={setCollectionMethod} currency="ARS" errors={ticketErrors}/>{errors.capacity && <span role="alert" className="mt-1 block text-xs text-danger">{errors.capacity}</span>}</div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-edit-status" className="text-sm font-medium text-text-primary">Estado</label>
            <select
              id="event-edit-status"
              className="w-full h-10 px-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
              value={form.status}
              onChange={handleChange('status')}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.status && <span className="text-xs text-danger">{errors.status}</span>}
          </div>
        </div>

        <div className="pt-6 flex justify-end gap-3 border-t border-border-subtle">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={loading}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
