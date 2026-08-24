import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../context/OnboardingContext';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { DateTimeInput } from '../../components/ui/DateTimeInput';
import { Button } from '../../components/ui/Button';
import { Loader } from '../../components/ui/Loader';

const ADMIN_PAGE_SIZE = 8;

const initialForm = {
  name: '',
  description: '',
  startDate: '',
  endDate: '',
  location: '',
  capacity: '',
  price: '',
  status: 'draft',
  registration_mode: 'custom',
  adminId: '',
};

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador' },
  { value: 'active', label: 'Activo' },
  { value: 'finished', label: 'Finalizado' },
  { value: 'archived', label: 'Archivado' },
];

const formatAdminLabel = (admin) => {
  if (!admin) return '';
  if (admin.name && admin.email) return `${admin.name} (${admin.email})`;
  return admin.name || admin.email || 'Administrador';
};

export default function CreateEventModal({ open, onClose, onCreated }) {
  const { user, reloadUser } = useAuth();
  const { isActive, currentStep, markStepComplete, nextStep } = useOnboarding() || {};
  const isAdmin = user?.accessScope === 'admin';
  const toast = useToast();
  const navigate = useNavigate();
  
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const [adminOptions, setAdminOptions] = useState([]);
  const [adminPagination, setAdminPagination] = useState({ page: 1, limit: ADMIN_PAGE_SIZE, total: 0, pages: 0 });
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [adminReloadToken, setAdminReloadToken] = useState(0);
  const selectedAdminIdRef = useRef('');

  useEffect(() => {
    if (!open) return;
    setForm(initialForm);
    setErrors({});
    setSubmitError('');
    setAdminQuery('');
    setAdminSearch('');
    setAdminPage(1);
    setAdminOptions([]);
    setAdminPagination({ page: 1, limit: ADMIN_PAGE_SIZE, total: 0, pages: 0 });
    setAdminError('');
    setAdminDropdownOpen(true);
    setSelectedAdmin(null);
    setAdminReloadToken(0);
    selectedAdminIdRef.current = '';
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setAdminSearch(adminQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [adminQuery, open]);

  useEffect(() => {
    if (!open) return;
    setAdminPage(1);
  }, [adminSearch, open]);

  useEffect(() => {
    if (!open || isAdmin) return;
    let cancelled = false;

    const loadAdmins = async () => {
      setAdminLoading(true);
      setAdminError('');
      try {
        const { data } = await api.get('/api/superadmin/admins', {
          params: { page: adminPage, limit: ADMIN_PAGE_SIZE, ...(adminSearch ? { search: adminSearch } : {}) },
        });
        if (cancelled) return;
        const nextAdmins = data?.data?.admins || [];
        const nextPagination = data?.data?.pagination || {
          page: adminPage, limit: ADMIN_PAGE_SIZE, total: nextAdmins.length, pages: nextAdmins.length ? 1 : 0,
        };
        setAdminOptions(nextAdmins);
        setAdminPagination(nextPagination);
        setAdminDropdownOpen(true);
        if (!selectedAdminIdRef.current && nextAdmins[0]) {
          setForm((current) => ({ ...current, adminId: nextAdmins[0].id }));
          setSelectedAdmin(nextAdmins[0]);
          selectedAdminIdRef.current = nextAdmins[0].id;
        }
      } catch (err) {
        if (cancelled) return;
        setAdminError(err.response?.data?.error?.message || 'No se pudieron cargar los administradores.');
        setAdminOptions([]);
        setAdminPagination({ page: adminPage, limit: ADMIN_PAGE_SIZE, total: 0, pages: 0 });
      } finally {
        if (!cancelled) setAdminLoading(false);
      }
    };
    loadAdmins();
    return () => { cancelled = true; };
  }, [open, isAdmin, adminPage, adminSearch, adminReloadToken]);

  if (!open) return null;

  function validate(values) {
    const errs = {};
    if (!values.name.trim()) errs.name = 'El nombre es obligatorio.';
    if (!values.startDate) errs.startDate = 'La fecha de inicio es obligatoria.';
    if (!values.endDate) errs.endDate = 'La fecha de fin es obligatoria.';
    if (!values.location.trim()) errs.location = 'La ubicacion es obligatoria.';
    if (!values.capacity.trim()) errs.capacity = 'La capacidad es obligatoria.';
    if (!values.price.trim()) errs.price = 'El precio es obligatorio.';
    if (!values.status) errs.status = 'El estado es obligatorio.';
    if (!values.registration_mode) errs.registration_mode = 'El modo de registro es obligatorio.';
    if (!isAdmin && !values.adminId) errs.adminId = 'Debes seleccionar un administrador.';

    const capacity = Number(values.capacity);
    if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
      errs.capacity = 'La capacidad debe ser un numero entero mayor a 0.';
    }
    const price = Number(values.price);
    if (values.price && (Number.isNaN(price) || price < 0)) {
      errs.price = 'El precio debe ser un numero mayor o igual a 0.';
    }
    if (values.startDate && values.endDate) {
      const start = new Date(values.startDate);
      const end = new Date(values.endDate);
      if (Number.isNaN(start.getTime())) errs.startDate = 'La fecha de inicio no es valida.';
      if (Number.isNaN(end.getTime())) errs.endDate = 'La fecha de fin no es valida.';
      if (!errs.startDate && !errs.endDate && end <= start) {
        errs.endDate = 'La fecha de fin debe ser posterior a la de inicio.';
      }
    }
    return errs;
  }

  const handleChange = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  };

  const handleAdminSelect = (admin) => {
    setForm((current) => ({ ...current, adminId: admin.id }));
    setSelectedAdmin(admin);
    selectedAdminIdRef.current = admin.id;
    setAdminDropdownOpen(false);
    setErrors((current) => ({ ...current, adminId: undefined }));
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
          startDate: form.startDate,
          endDate: form.endDate,
        },
        location: { address: form.location.trim() },
        settings: { capacity: Number(form.capacity), price: Number(form.price) },
        registration_mode: form.registration_mode,
        ...(isAdmin ? {} : { adminId: form.adminId || null }),
      };
      const { data } = await api.post('/api/superadmin/events', payload);
      const createdEvent = data?.data?.event;
      if (createdEvent?.id && form.status !== 'active') {
        await api.patch(`/api/superadmin/events/${createdEvent.id}`, { status: form.status });
      }
      
      if (createdEvent?.id && reloadUser) {
        await reloadUser();
      }

      onCreated?.();
      toast.success(`Evento "${form.name.trim()}" creado exitosamente.`);
      onClose();
      
      if (createdEvent?.id) {
        if (isActive && currentStep === 4 && markStepComplete && nextStep) {
          await markStepComplete(4);
          await nextStep();
          navigate(`/event/${createdEvent.id}/forms`);
        } else {
          navigate(`/event/${createdEvent.id}`);
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No se pudo crear el evento. Revisa los datos e intenta de nuevo.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = adminPagination.pages || 0;
  const hasAdmins = adminOptions.length > 0;
  const isGlobalAdmin = user?.accessScope === 'superadmin' || user?.accessScope === 'admin';

  return (
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title="Crear Evento"
      description={isGlobalAdmin ? "Completa los datos para publicar un nuevo evento desde SuperAdmin." : "Completa la información básica para configurar tu nuevo evento."}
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
            <label htmlFor="event-name" className="text-sm font-medium text-text-primary">Nombre</label>
            <Input
              id="event-name"
              value={form.name}
              onChange={handleChange('name')}
              placeholder="Nombre del evento"
              error={!!errors.name}
            />
            {errors.name && <span className="text-xs text-danger">{errors.name}</span>}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-description" className="text-sm font-medium text-text-primary">Descripción</label>
            <textarea
              id="event-description"
              className={`w-full px-3 py-2 text-sm bg-background border ${errors.description ? 'border-semantic-error focus:ring-semantic-error' : 'border-border focus:ring-brand-primary'} rounded-md focus:outline-none focus:ring-2 resize-y min-h-[110px]`}
              value={form.description}
              onChange={handleChange('description')}
              placeholder="Breve descripción del evento"
              rows={4}
            />
            {errors.description && <span className="text-xs text-danger">{errors.description}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-start" className="text-sm font-medium text-text-primary">Fecha inicio</label>
            <DateTimeInput
              id="event-start"
              value={form.startDate}
              onChange={handleChange('startDate')}
              error={!!errors.startDate}
            />
            {errors.startDate && <span className="text-xs text-danger">{errors.startDate}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-end" className="text-sm font-medium text-text-primary">Fecha fin</label>
            <DateTimeInput
              id="event-end"
              value={form.endDate}
              onChange={handleChange('endDate')}
              error={!!errors.endDate}
            />
            {errors.endDate && <span className="text-xs text-danger">{errors.endDate}</span>}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="event-location" className="text-sm font-medium text-text-primary">Ubicación</label>
            <Input
              id="event-location"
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
            <label htmlFor="event-capacity" className="text-sm font-medium text-text-primary">Capacidad</label>
            <Input
              id="event-capacity"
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

          <div className="space-y-1.5">
            <label htmlFor="event-price" className="text-sm font-medium text-text-primary">Precio</label>
            <Input
              id="event-price"
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={handleChange('price')}
              placeholder="0.00"
              error={!!errors.price}
            />
            <p className="text-xs text-text-muted mt-1">El asistente pagará el Cargo por Servicio de IdentifiKTe sobre este monto base.</p>
            {errors.price && <span className="text-xs text-danger">{errors.price}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-status" className="text-sm font-medium text-text-primary">Estado</label>
            {isAdmin ? (
              <div className="w-full h-10 px-3 py-2 text-sm bg-surface text-text-secondary border border-border rounded-md flex items-center">
                Borrador (Requiere Aprobación)
              </div>
            ) : (
              <select id="event-status" className="w-full h-10 px-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary" value={form.status} onChange={handleChange('status')}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            )}
            {errors.status && <span className="text-xs text-danger">{errors.status}</span>}
          </div>

          {!isAdmin && (
            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="admin-search" className="text-sm font-medium text-text-primary">Administrador responsable</label>
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                    <input
                      id="admin-search"
                      className="w-full h-10 pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
                      value={adminQuery}
                      onChange={(event) => { setAdminQuery(event.target.value); setAdminDropdownOpen(true); }}
                      onFocus={() => setAdminDropdownOpen(true)}
                      placeholder="Buscar por nombre o email"
                      autoComplete="off"
                    />
                  </div>
                  <button
                    type="button"
                    className="w-10 h-10 rounded-md border border-border bg-surface-white text-text-secondary flex items-center justify-center hover:bg-surface-overlay hover:text-text-primary transition-colors shrink-0"
                    onClick={() => setAdminDropdownOpen((current) => !current)}
                  >
                    {adminDropdownOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>

                {selectedAdmin && (
                  <div className="inline-flex flex-wrap gap-1.5 items-center text-xs px-3 py-2 rounded-md bg-brand-primary/10 text-brand-primary border border-brand-primary/20 w-fit">
                    <span className="font-bold">Seleccionado:</span>
                    <span>{formatAdminLabel(selectedAdmin)}</span>
                  </div>
                )}

                {errors.adminId && <span className="text-xs text-danger">{errors.adminId}</span>}

                {adminError && (
                  <div className="flex items-center gap-2 p-3 text-sm text-danger bg-semantic-error/10 border border-semantic-error/20 rounded-md">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{adminError}</span>
                    <button type="button" className="ml-auto px-2.5 py-1.5 rounded-full border border-semantic-error/30 bg-white text-danger text-xs font-bold" onClick={() => setAdminReloadToken((current) => current + 1)}>
                      Reintentar
                    </button>
                  </div>
                )}

                {adminDropdownOpen && (
                  <div className="border border-border rounded-lg bg-surface-white shadow-xl overflow-hidden mt-1 max-h-[280px] overflow-y-auto" role="listbox">
                    {adminLoading ? (
                      <div className="flex items-center gap-2 p-4 text-text-secondary text-sm">
                        <Loader className="w-4 h-4" />
                        Cargando administradores...
                      </div>
                    ) : hasAdmins ? (
                      <>
                        <div className="flex flex-col">
                          {adminOptions.map((admin) => {
                            const isSelected = form.adminId === admin.id;
                            return (
                              <button
                                key={admin.id}
                                type="button"
                                className={`w-full flex items-center justify-between gap-3 text-left p-3 border-b border-border-light last:border-b-0 hover:bg-surface-overlay transition-colors ${isSelected ? 'bg-brand-primary/5' : ''}`}
                                onClick={() => handleAdminSelect(admin)}
                              >
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="text-sm font-bold text-text-primary">{admin.name}</span>
                                  <span className="text-xs text-text-secondary truncate">{admin.email}</span>
                                </div>
                                <span className="text-[11px] uppercase tracking-wider text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-2 py-1 rounded-full shrink-0">
                                  {admin.role}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between gap-3 p-3 border-t border-border bg-surface text-xs text-text-secondary">
                          <span>{adminPagination.total} admins</span>
                          <div className="flex items-center gap-2">
                            <Button variant="secondary" size="compact" onClick={() => setAdminPage((current) => Math.max(1, current - 1))} disabled={adminLoading || adminPage <= 1}>
                              Anterior
                            </Button>
                            <span className="min-w-[40px] text-center font-bold text-text-primary">
                              {adminPagination.page} / {totalPages || 1}
                            </span>
                            <Button variant="secondary" size="compact" onClick={() => setAdminPage((current) => current + 1)} disabled={adminLoading || adminPage >= totalPages}>
                              Siguiente
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 p-4 text-text-secondary text-sm">
                        <AlertCircle size={16} />
                        <span>No se encontraron administradores.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="pt-6 flex justify-end gap-3 border-t border-border-subtle">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={loading} disabled={loading || adminLoading || (!isAdmin && !form.adminId)}>
            Crear evento
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
