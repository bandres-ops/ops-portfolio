import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, CircleUserRound, Eye, FileText, ImagePlus, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../context/OnboardingContext';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { DateTimeInput } from '../../components/ui/DateTimeInput';
import { Button } from '../../components/ui/Button';
import { getCreatedEventNavigation, getEventCreationOnboardingStep } from '../../utils/eventCreationNavigation';
import EventTicketTypesEditor from '../events/EventTicketTypesEditor';
import { PRICE_MODES } from '../../utils/ticketPricing';
import { COLLECTION_METHODS, resolveTicketQuantities } from '../../utils/eventPricingEstimate';
import { usePricingContext } from '../../hooks/usePricingContext';

const ADMIN_PAGE_SIZE = 8;

const initialForm = {
  name: '',
  description: '',
  startDate: '',
  endDate: '',
  location: '',
  capacity: '',
  price: '',
  ticket_pricing_mode: PRICE_MODES.FINAL,
  status: 'draft',
  registration_mode: 'custom',
  adminId: '',
};
const initialTickets = [{ id: 'ticket-general', name: 'General', description: '', quantity: '', price: '', pricing_mode: PRICE_MODES.FINAL, active: true }];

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
  const { isActive, currentStep, markStepComplete, goToStep } = useOnboarding() || {};
  const isAdmin = user?.accessScope === 'admin';
  const toast = useToast();
  const navigate = useNavigate();
  
  const [form, setForm] = useState(initialForm);
  const [tickets, setTickets] = useState(initialTickets);
  const [ticketErrors, setTicketErrors] = useState({});
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const [adminOptions, setAdminOptions] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminReloadToken, setAdminReloadToken] = useState(0);
  const [collectionMethod, setCollectionMethod] = useState(COLLECTION_METHODS.TRANSFER);
  const pricing = usePricingContext({ enabled: open && (isAdmin || Boolean(form.adminId)), adminId: isAdmin ? undefined : form.adminId });
  const resolvedTickets = resolveTicketQuantities(tickets, form.capacity);
  const selectedAdminIdRef = useRef('');
  const formRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setForm(initialForm);
    setTickets(initialTickets);
    setCollectionMethod(COLLECTION_METHODS.TRANSFER);
    setTicketErrors({});
    setStep(1);
    setErrors({});
    setSubmitError('');
    setAdminQuery('');
    setAdminSearch('');
    setAdminPage(1);
    setAdminOptions([]);
    setAdminError('');
    setAdminReloadToken(0);
    selectedAdminIdRef.current = '';
  }, [open]);

  useEffect(() => {
    if (open && formRef.current) {
      const dialog = formRef.current.closest('[role="dialog"]');
      if (dialog?.scrollTo) dialog.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [open, step]);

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
        setAdminOptions(nextAdmins);
        if (!selectedAdminIdRef.current && nextAdmins[0]) {
          setForm((current) => ({ ...current, adminId: nextAdmins[0].id }));
          selectedAdminIdRef.current = nextAdmins[0].id;
        }
      } catch (err) {
        if (cancelled) return;
        setAdminError(err.response?.data?.error?.message || 'No se pudieron cargar los administradores.');
        setAdminOptions([]);
      } finally {
        if (!cancelled) setAdminLoading(false);
      }
    };
    loadAdmins();
    return () => { cancelled = true; };
  }, [open, isAdmin, adminPage, adminSearch, adminReloadToken]);

  if (!open) return null;

  function validate(values, throughStep = 3) {
    const errs = {};
    if (throughStep >= 1) {
      if (!values.name.trim()) errs.name = 'El nombre es obligatorio.';
      if (!values.startDate) errs.startDate = 'La fecha de inicio es obligatoria.';
      if (!values.endDate) errs.endDate = 'La fecha de fin es obligatoria.';
      if (!values.location.trim()) errs.location = 'La ubicacion es obligatoria.';
    }

    if (throughStep >= 2) {
      if (!values.capacity.trim()) errs.capacity = 'La capacidad es obligatoria.';
      if (!values.registration_mode) errs.registration_mode = 'El modo de registro es obligatorio.';
      const capacity = Number(values.capacity);
      if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
        errs.capacity = 'La capacidad debe ser un numero entero mayor a 0.';
      }
      const activeTickets = resolvedTickets.filter((ticket) => ticket.active !== false);
      const invalid = {};
      activeTickets.forEach((ticket) => {
        if (!ticket.name.trim() || ticket.quantity === '' || ticket.quantity == null || !Number.isInteger(Number(ticket.quantity)) || Number(ticket.quantity) < 0 || !Number.isFinite(Number(ticket.price)) || Number(ticket.price) < 0 || Number(ticket.price) > 100000000 || Math.abs(Math.round(Number(ticket.price) * 100) / 100 - Number(ticket.price)) >= 1e-8) invalid[ticket.id] = 'Completá nombre, cantidad entera y precio válido para esta entrada.';
      });
      if (activeTickets.length === 0) errs.capacity = 'Agregá al menos un tipo de entrada activo.';
      if (new Set(activeTickets.map((ticket) => ticket.name.trim().toLowerCase())).size !== activeTickets.length) errs.capacity = 'Los nombres de las entradas deben ser únicos.';
      if (resolvedTickets.reduce((sum, ticket) => sum + (Number(ticket.quantity) || 0), 0) > capacity) errs.capacity = 'La suma de entradas supera la capacidad total del evento.';
      if (Object.keys(invalid).length) errs.capacity ||= 'Revisá los datos de las entradas.';
      setTicketErrors(invalid);
    }

    if (throughStep >= 1 && values.startDate && values.endDate) {
      const start = new Date(values.startDate);
      const end = new Date(values.endDate);
      if (Number.isNaN(start.getTime())) errs.startDate = 'La fecha de inicio no es valida.';
      if (Number.isNaN(end.getTime())) errs.endDate = 'La fecha de fin no es valida.';
      if (!errs.startDate && !errs.endDate && end <= start) {
        errs.endDate = 'La fecha de fin debe ser posterior a la de inicio.';
      }
    }
    if (throughStep >= 3) {
      if (!values.status) errs.status = 'El estado es obligatorio.';
      if (!isAdmin && !values.adminId) errs.adminId = 'Debes seleccionar un administrador.';
    }
    return errs;
  }

  const handleContinue = (event) => {
    event?.preventDefault();
    setSubmitError('');
    const nextErrors = validate(form, step);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setStep((current) => Math.min(current + 1, 3));
  };

  const handleChange = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  };

  const handleAdminSelect = (admin) => {
    setForm((current) => ({ ...current, adminId: admin.id }));
    selectedAdminIdRef.current = admin.id;
    setErrors((current) => ({ ...current, adminId: undefined }));
    setSubmitError('');
  };

  const handleSubmit = async (event, saveAsDraft = false) => {
    event.preventDefault();
    if (step < 3) {
      handleContinue();
      return;
    }
    setSubmitError('');
    const nextErrors = validate(form, 3);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const finalStatus = saveAsDraft ? 'draft' : form.status;
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        dates: {
          startDate: form.startDate,
          endDate: form.endDate,
        },
        location: { address: form.location.trim() },
        settings: { capacity: Number(form.capacity), price: Number(resolvedTickets.find((ticket) => ticket.active !== false)?.price || 0), ticket_pricing_mode: resolvedTickets[0]?.pricing_mode || form.ticket_pricing_mode, ticket_types: resolvedTickets, pricing_estimate_method: collectionMethod },
        registration_mode: form.registration_mode,
        status: isAdmin ? 'draft' : finalStatus,
        ...(isAdmin ? {} : { adminId: form.adminId || null }),
      };
      const { data } = await api.post('/api/superadmin/events', payload);
      const createdEvent = data?.data?.event;
      if (createdEvent?.id && createdEvent.status !== finalStatus) {
        await api.patch(`/api/superadmin/events/${createdEvent.id}`, { status: finalStatus });
      }
      
      if (createdEvent?.id && reloadUser) {
        await reloadUser();
      }

      onCreated?.();
      toast.success(`Evento "${form.name.trim()}" creado exitosamente.`);
      if (createdEvent?.id) {
        if (isActive && currentStep === 4 && markStepComplete && goToStep) {
          await markStepComplete(4);
          const onboardingStep = getEventCreationOnboardingStep(form.registration_mode);
          if (onboardingStep > 5) await markStepComplete(5);
          await goToStep(onboardingStep);
        }
        const destination = getCreatedEventNavigation({ ...createdEvent, status: finalStatus }, form.registration_mode);
        navigate(destination.pathname, { state: destination.state });
      }
      onClose();
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No se pudo crear el evento. Revisa los datos e intenta de nuevo.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const previewName = form.name.trim() || 'Tu próximo evento';
  const firstPrice = resolvedTickets.find((ticket) => ticket.active !== false)?.price;
  const priceLabel = firstPrice === '' || firstPrice == null ? 'A confirmar' : Number(firstPrice) === 0 ? 'Gratis' : Number(firstPrice).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
  const previewDate = form.startDate ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(form.startDate)) : 'Elegí fecha y hora';
  const statusLabel = STATUS_OPTIONS.find((option) => option.value === form.status)?.label || 'Borrador';
  const handleBack = () => {
    setSubmitError('');
    setErrors({});
    setStep((current) => Math.max(current - 1, 1));
  };

  return <Dialog isOpen={true} onClose={() => !loading && onClose()} title="Crear evento" description="Completá los tres pasos para crear el evento y obtener su enlace." size="full" className="max-w-5xl">
    {submitError && <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-semantic-error/30 bg-semantic-error/10 p-3 text-sm text-danger"><AlertCircle size={16}/>{submitError}</div>}
    <form ref={formRef} onSubmit={(event) => handleSubmit(event)} noValidate>
      <div aria-label={`Paso ${step} de 3`} className="mb-6 grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-3">
        <Step n="1" label="Información básica" active={step === 1} complete={step > 1}/>
        <span className={`h-px ${step > 1 ? 'bg-brand-primary/70' : 'bg-border'}`}/>
        <Step n="2" label="Entradas y capacidad" active={step === 2} complete={step > 2}/>
        <span className={`h-px ${step > 2 ? 'bg-brand-primary/70' : 'bg-border'}`}/>
        <Step n="3" label="Publicación" active={step === 3}/>
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,.95fr)]">
        <main className="space-y-4">
          {step === 1 && <section className="rounded-xl border border-border bg-surface/45 p-5">
            <Title icon={FileText} title="Información básica" text="Contá sobre tu evento. Esta información será visible para tus asistentes."/>
            <div className="mt-5 space-y-4">
              <FormField label="Nombre del evento" error={errors.name}><Input id="event-name" value={form.name} onChange={handleChange('name')} placeholder="Ej: Conferencia de Innovación 2026" error={!!errors.name}/></FormField>
              <FormField label="Descripción"><textarea id="event-description" className="min-h-24 w-full rounded-[10px] border border-border bg-input-background px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-brand-primary" value={form.description} onChange={handleChange('description')} placeholder="Contá brevemente de qué se trata tu evento…" maxLength={500}/><p className="mt-1 text-right text-[11px] text-text-muted">{form.description.length}/500</p></FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Fecha y hora de inicio" error={errors.startDate}><DateTimeInput id="event-start" value={form.startDate} onChange={handleChange('startDate')} error={!!errors.startDate}/></FormField>
                <FormField label="Fecha y hora de fin" error={errors.endDate}><DateTimeInput id="event-end" value={form.endDate} onChange={handleChange('endDate')} error={!!errors.endDate}/></FormField>
              </div>
              <FormField label="Ubicación" error={errors.location}><Input id="event-location" value={form.location} onChange={handleChange('location')} placeholder="Dirección, ciudad o lugar del evento" leftIcon={<MapPin size={16}/>} error={!!errors.location}/></FormField>
            </div>
          </section>}

          {step === 2 && <section className="rounded-xl border border-border bg-surface/45 p-5">
            <Title icon={CircleUserRound} title="Entradas y capacidad" text="Elegí cómo se inscribirán tus asistentes y definí los datos de las entradas."/>
            <div className="mt-5">
              <p className="mb-2 text-sm font-medium text-text-secondary">Modo de inscripción</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <Mode value="quick" title="Compra rápida" text="Ideal para entradas simples. Datos mínimos." selected={form.registration_mode === 'quick'} onChange={handleChange('registration_mode')}/>
                <Mode value="basic" title="Registro básico" text="Solicita información estándar del asistente." selected={form.registration_mode === 'basic'} onChange={handleChange('registration_mode')}/>
                <Mode value="custom" title="Formulario completo" text="Constructor completo personalizable." selected={form.registration_mode === 'custom'} onChange={handleChange('registration_mode')}/>
              </div>
              {errors.registration_mode && <p className="mt-2 text-xs text-danger">{errors.registration_mode}</p>}
            </div>
            <div className="mt-6 border-t border-border-subtle pt-5">
              <Title icon={Users} title="Entradas y capacidad" text="Definí la capacidad total y el precio base de tus entradas."/>
              <div className="mt-5"><EventTicketTypesEditor tickets={tickets} onChange={setTickets} eventCapacity={form.capacity} onEventCapacityChange={(value) => setForm((current) => ({ ...current, capacity: value }))} feePercent={pricing.feePercent} tariffCatalog={pricing.tariffCatalog} pricingLoading={pricing.loading} pricingError={pricing.error} onRetryPricing={pricing.retry} planCode={pricing.planCode} collectionMethod={collectionMethod} onCollectionMethodChange={setCollectionMethod} errors={ticketErrors}/>{errors.capacity && <p role="alert" className="mt-2 text-xs text-danger">{errors.capacity}</p>}</div>
            </div>
          </section>}

          {step === 3 && <>
            <section className="rounded-xl border border-border bg-surface/45 p-5">
              <Title icon={ShieldCheck} title="Publicación" text="Revisá cómo quedará el evento al crearlo."/>
              <div className="mt-5">
                <FormField label="Estado inicial" error={errors.status}>
                  {isAdmin
                    ? <div className="flex min-h-11 items-center rounded-[10px] border border-border bg-input-background px-3.5 text-sm text-text-secondary">Borrador · requiere aprobación</div>
                    : <select id="event-status" className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3.5 text-sm text-text-primary" value={form.status} onChange={handleChange('status')}>{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
                </FormField>
                <p className="mt-3 rounded-lg border border-border bg-background/50 p-3 text-sm leading-5 text-text-secondary">
                  {isAdmin || form.status === 'draft'
                    ? 'El evento quedará en borrador. Su enlace estará preparado en el panel, pero será público cuando se apruebe y publique.'
                    : 'Al crear el evento, irás a su panel. Allí tendrás el enlace público para copiar y compartir.'}
                </p>
              </div>
            </section>
            {!isAdmin && <section className="rounded-xl border border-border bg-surface/45 p-5">
              <Title icon={CircleUserRound} title="Administrador responsable" text="Asigná quién gestionará este evento."/>
              <select aria-label="Administrador responsable" className="mt-4 h-11 w-full rounded-[10px] border border-border bg-input-background px-3.5 text-sm text-text-primary" value={form.adminId} onChange={(event) => { const admin = adminOptions.find((item) => item.id === event.target.value); if (admin) handleAdminSelect(admin); }}>
                <option value="">Seleccionar administrador</option>
                {adminOptions.map((admin) => <option key={admin.id} value={admin.id}>{formatAdminLabel(admin)}</option>)}
              </select>
              {adminLoading && <p className="mt-2 text-xs text-text-secondary">Cargando administradores…</p>}
              {adminError && <p className="mt-2 text-xs text-danger">{adminError}</p>}
              {errors.adminId && <p className="mt-2 text-xs text-danger">{errors.adminId}</p>}
            </section>}
          </>}
        </main>

        <aside>
          <section className="rounded-xl border border-border bg-surface/45 p-4">
            <Title icon={Eye} title="Vista previa" text="Así se verá tu evento para los asistentes."/>
            <div className="mt-4 grid h-40 place-items-center rounded-lg border border-brand-primary/35 bg-[radial-gradient(circle_at_80%_10%,rgba(29,229,188,.22),transparent_37%),linear-gradient(145deg,rgba(12,53,51,.88),rgba(10,14,15,.95))] text-center">
              <div className="rounded-lg border border-dashed border-brand-primary/45 px-4 py-3 text-xs text-text-secondary"><ImagePlus className="mx-auto mb-1.5 text-brand-primary" size={22}/>La imagen se podrá agregar<br/>cuando el evento esté creado.</div>
            </div>
            <span className="mt-4 inline-flex rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-text-secondary">{statusLabel}</span>
            <h3 className="mt-3 text-xl font-bold text-text-primary">{previewName}</h3>
            <div className="mt-3 space-y-2 text-xs text-text-secondary"><p className="flex items-center gap-2"><CalendarDays size={15}/>{previewDate}</p><p className="flex items-center gap-2"><MapPin size={15}/>{form.location || 'Ubicación por definir'}</p></div>
            <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-border-subtle py-4 text-center"><div><dt className="text-[10px] text-text-muted">Capacidad</dt><dd className="mt-1 font-bold text-text-primary">{form.capacity || '—'}</dd></div><div className="border-x border-border-subtle"><dt className="text-[10px] text-text-muted">Precio desde</dt><dd className="mt-1 font-bold text-text-primary">{priceLabel}</dd></div><div><dt className="text-[10px] text-text-muted">Inscripción</dt><dd className="mt-1 font-bold text-text-primary">{form.registration_mode === 'quick' ? 'Rápida' : form.registration_mode === 'basic' ? 'Básica' : 'Completa'}</dd></div></dl>
            <p className="mt-4 flex gap-2 rounded-lg border border-border bg-background/50 p-3 text-xs leading-5 text-text-secondary"><Eye size={16} className="shrink-0 text-brand-primary"/>Al terminar, encontrarás el enlace del evento en su panel.</p>
          </section>
        </aside>
      </div>

      <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <span className="flex items-center gap-2 text-xs text-text-secondary"><ShieldCheck size={17} className="text-brand-primary"/>Paso {step} de 3 · Tus datos se conservan al avanzar y volver.</span>
        <div className="flex flex-wrap justify-end gap-3">
          {step > 1 && <Button type="button" variant="secondary" onClick={handleBack} disabled={loading}><ChevronLeft size={16}/> Volver</Button>}
          {step < 3
            ? <Button type="button" variant="primary" onClick={handleContinue} disabled={loading}>Continuar a {step === 1 ? 'entradas' : 'publicación'} <ArrowRight size={17}/></Button>
            : <>
              <Button type="button" variant="secondary" onClick={(event) => handleSubmit(event, true)} disabled={loading || adminLoading}>Guardar borrador</Button>
              <Button type="submit" variant="primary" isLoading={loading} disabled={loading || adminLoading}>Crear evento y ver enlace <ArrowRight size={17}/></Button>
            </>}
        </div>
      </footer>
    </form>
  </Dialog>;
}
function Step({ n, label, active = false, complete = false }) { return <div aria-current={active ? 'step' : undefined} className="flex items-center gap-2 text-xs font-semibold"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border ${active || complete ? 'border-brand-primary bg-brand-primary text-black' : 'border-border bg-surface text-text-secondary'}`}>{complete ? <Check size={15} aria-hidden="true"/> : n}</span><span className={active || complete ? 'text-brand-primary' : 'text-text-secondary'}>{label}</span></div>; }
function Title({ icon: Icon, title, text }) { return <div className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary"><Icon size={20}/></span><div><h3 className="font-bold text-text-primary">{title}</h3><p className="mt-0.5 text-xs text-text-secondary">{text}</p></div></div>; }
function FormField({ label, error, children }) { return <label className="block text-sm font-medium text-text-secondary"><span>{label}</span><div className="mt-1.5">{children}</div>{error && <span className="mt-1 block text-xs text-danger">{error}</span>}</label>; }
function Mode({ value, title, text, selected, onChange }) { return <label className={`cursor-pointer rounded-lg border p-3 transition ${selected ? 'border-brand-primary bg-brand-primary/[.07] shadow-[0_0_0_1px_rgba(32,229,194,.18)]' : 'border-border bg-background/35 hover:border-brand-primary/50'}`}><input className="sr-only" type="radio" name="registration_mode" value={value} checked={selected} onChange={onChange}/><span className="flex items-start gap-2"><CheckCircle2 size={17} className={selected ? 'text-brand-primary' : 'text-text-muted'}/><span><span className="block text-sm font-bold text-text-primary">{title}</span><span className="mt-1 block text-xs leading-4 text-text-secondary">{text}</span></span></span></label>; }
