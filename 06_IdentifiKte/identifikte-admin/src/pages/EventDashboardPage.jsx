import { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, Camera, CheckCircle, ChevronLeft, ChevronRight, CircleAlert, CreditCard, Ellipsis, Eye, Globe2, Mail, QrCode, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Ticket, Undo2, UserPlus, Users, XCircle } from 'lucide-react';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { hasPermission } from '../utils/access';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { useDebounce } from '../hooks/useDebounce';
import RegistrationDetailsModal from '../components/data/RegistrationDetailsModal';
import PaymentConfirmationModal from '../components/data/PaymentConfirmationModal';
import ManualRegistrationModal from '../components/registrations/ManualRegistrationModal';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FilterDrawer, FilterChip } from '../components/ui/FilterDrawer';
import {
  filterRegistrationsByAddon,
  getAddonFilterOptions,
  getPaymentRate,
  getStatusLabel,
} from '../utils/eventDashboardFilters';
import { getRegistrationPaymentOriginLabel } from '../utils/registrationPaymentOrigin';
import PublicEventLinkPanel from '../components/events/PublicEventLinkPanel';
import { RegistrationHeaderActions } from '../components/registrations/RegistrationHeaderActions';

const PAY_STATUS = {
  paid:    { label: 'Pagado',   variant: 'success' },
  pending: { label: 'Pendiente', variant: 'warning' },
  failed:  { label: 'Fallido',   variant: 'error' },
  refunded:{ label: 'Reembolsado', variant: 'error' },
  charged_back: { label: 'Contracargo', variant: 'error' },
  chargeback: { label: 'Contracargo', variant: 'error' },
  cancelled: { label: 'Cancelado', variant: 'error' },
};

const getErrorMessage = (err, fallback) =>
  err?.response?.data?.error?.message || fallback;

const getInitials = (name = '') => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0])
  .join('')
  .toUpperCase() || '—';

const avatarTones = [
  'bg-brand-primary/20 text-brand-primary',
  'bg-blue-500/15 text-blue-300',
  'bg-violet-500/15 text-violet-300',
  'bg-amber-500/15 text-amber-200',
];

const getOriginIcon = (source) => {
  const value = String(source || '').toLowerCase();
  if (value.includes('instagram')) return Camera;
  if (value.includes('web') || value.includes('mercado')) return Globe2;
  if (value.includes('transfer')) return CreditCard;
  if (value.includes('manual') || value.includes('staff')) return UserPlus;
  return Ticket;
};

export default function EventDashboardPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const createdEvent = location.state?.eventCreated ? location.state.createdEvent : null;
  const { user } = useAuth();
  const toast = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState(null);
  const [event, setEvent] = useState(() => createdEvent ? {
    slug: createdEvent.slug,
    status: createdEvent.status,
    registration_mode: createdEvent.registrationMode,
  } : null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterAddon, setFilterAddon] = useState('');
  const [selectedRegistrationIds, setSelectedRegistrationIds] = useState([]);
  const [page, setPage] = useState(1);
  const [paginationInfo, setPaginationInfo] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [resendTarget, setResendTarget] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [detailsTarget, setDetailsTarget] = useState(null);
  const [confirmPaymentTarget, setConfirmPaymentTarget] = useState(null);
  const [exportingKey, setExportingKey] = useState('');

  const [rejectTarget, setRejectTarget] = useState(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectNotes, setRejectNotes] = useState('');
  const [refundTarget, setRefundTarget] = useState(null);
  const [isMarkingRefunded, setIsMarkingRefunded] = useState(false);

  const [editEmailTarget, setEditEmailTarget] = useState(null);
  const [newEmail, setNewEmail] = useState('');
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isManualRegistrationOpen, setIsManualRegistrationOpen] = useState(false);
  
  const fileInputRef = useRef(null);
  const parentRef = useRef(null);
  
  const canUpdateRegistrations = hasPermission(user?.permissions, 'registrations.update');
  const canCancelRegistrations = hasPermission(user?.permissions, 'registrations.cancel');
  const canReadRegistrations = hasPermission(user?.permissions, 'registrations.read');
  // Owners and administrators always have access to the event's operational
  // summary. Do not hide the whole registration overview just because a
  // cached client session did not include the explicit permission map.
  const isEventAdministrator = ['owner', 'admin', 'superadmin', 'saas_owner'].includes(user?.role)
    || ['owner', 'admin', 'superadmin'].includes(user?.accessScope);
  const canReadStats = isEventAdministrator || hasPermission(user?.permissions, 'event.stats.read');
  const canManageForm = hasPermission(user?.permissions, 'event.form.manage');
  const canCreateManualRegistration = hasPermission(user?.permissions, 'registrations.manual_create');
  
  // Extract filterable addon fields (select/radio with options, checkbox with price/limit)
  const addonFilterOptions = useMemo(() => {
    return getAddonFilterOptions(event?.registration_form_schema);
    /*
    if (!event?.registration_form_schema) return [];
    const schema = event.registration_form_schema;
    let fields = [];
    if (Array.isArray(schema?.fields)) {
      fields = schema.fields;
    } else {
      const sections = Array.isArray(schema) ? schema : Array.isArray(schema?.sections) ? schema.sections : [];
      fields = sections.flatMap(s => Array.isArray(s?.fields) ? s.fields : []);
    }
    const opts = [];
    for (const field of fields) {
      if ((field.type === 'select' || field.type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
        // Only include fields where at least one option has price or limit (addon/stock fields)
        const isAddonField = field.options.some(o => o.price != null || o.limit != null);
        if (!isAddonField) continue;
        for (const opt of field.options) {
          if (!opt.value) continue;
          opts.push({
            label: `${field.label}: ${opt.label || opt.value}`,
            filterKey: `${field.key}::${opt.value}`,
          });
        }
      } else if (field.type === 'checkbox' && (field.price != null || field.limit != null)) {
        opts.push({
          label: `${field.label}: Sí`,
          filterKey: `${field.key}::__checked__`,
        });
      }
    }
    return opts;
    */
  }, [event?.registration_form_schema]);

  // Filter registrations by selected addon option
  const filteredRegistrations = useMemo(() => {
    return filterRegistrationsByAddon(registrations, filterAddon);
    /*
    if (!filterAddon) return registrations;
    const sepIdx = filterAddon.indexOf('::');
    if (sepIdx === -1) return registrations;
    const key = filterAddon.slice(0, sepIdx);
    const value = filterAddon.slice(sepIdx + 2);
    return registrations.filter(reg => {
      const ad = reg.additional_data || {};
      if (value === '__checked__') {
        const v = ad[key];
        return v === true || v === 'true' || v === 'on' || v === 1;
      }
      return String(ad[key] || '') === value;
    });
    */
  }, [registrations, filterAddon]);

  const rowVirtualizer = useVirtualizer({
    count: filteredRegistrations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64, // Altura estimada de la fila
    overscan: 5,
  });

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const promises = [
        api.get(`/api/events/${eventId}/registrations`, {
          params: { search: debouncedSearch, status: filterStatus || undefined, page, limit: 50 },
        }),
        api.get(`/api/events/${eventId}/settings`)
      ];

      const statsIndex = canReadStats ? promises.push(api.get(`/api/events/${eventId}/stats`)) - 1 : -1;
      const formSchemaIndex = canManageForm ? promises.push(api.get(`/api/events/${eventId}/form-schema`)) - 1 : -1;

      const results = await Promise.allSettled(promises);

      const regRes = results[0];
      const eventSettingsRes = results[1];
      const statsRes = statsIndex !== -1 ? results[statsIndex] : null;
      const eventRes = formSchemaIndex !== -1 ? results[formSchemaIndex] : null;

      if (regRes.status === 'fulfilled') {
        const registrationData = regRes.value.data.data;
        setRegistrations(registrationData.registrations);
        // The registrations response already includes the event summary for
        // everyone allowed to read registrations. Use it as the primary
        // source so transfers/manual events do not lose their metric blocks
        // when the dedicated stats permission is absent from a stale session.
        if (registrationData.stats) {
          setStats(registrationData.stats);
        }
        if (registrationData.pagination) {
          setPaginationInfo(registrationData.pagination);
        }
      } else {
        const message = getErrorMessage(regRes.reason, 'No pudimos cargar las inscripciones.');
        setRegistrations([]);
        setLoadError(message);
        toast.error(message);
      }

      if (statsRes && statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data.data);
      }
      
      if (eventRes && eventRes.status === 'fulfilled') {
        setEvent({ registration_form_schema: eventRes.value.data.data.registrationFormSchema });
      }
      if (eventSettingsRes.status === 'fulfilled') {
        const eventData = eventSettingsRes.value.data?.data?.event || eventSettingsRes.value.data?.data;
        setEvent((current) => ({ ...current, ...eventData, slug: eventData?.slug, name: eventData?.name }));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [eventId, debouncedSearch, filterStatus, page, toast, canReadStats, canManageForm]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterStatus, filterAddon]);

  useEffect(() => {
    void fetchData();

    // Polling automático cada 15 segundos para refrescar check-ins y pagos
    const interval = setInterval(() => {
      void fetchData({ silent: true });
    }, 15000);

    return () => clearInterval(interval);
  }, [fetchData]);

  const handleMarkPaid = async (regId) => {
    setMarkingId(regId);
    try {
      await api.post(`/api/events/${eventId}/registrations/${regId}/mark-paid`, {});
      toast.success('Pago registrado correctamente.');
      await fetchData({ silent: true });
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'Error al registrar el pago.'));
    } finally {
      setMarkingId(null);
    }
  };

  const handleRequestResendQr = (registration) => {
    setResendTarget(registration);
  };

  const handleConfirmResendQr = async () => {
    if (!resendTarget) return;

    setResendingId(resendTarget.id);
    try {
      await api.post(`/api/events/${eventId}/registrations/${resendTarget.id}/resend-qr`, {});
      toast.success('QR puesto en cola para envío.');
      setResendTarget(null);
      await fetchData({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al reenviar código QR');
    } finally {
      setResendingId(null);
      setResendTarget(null);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      setIsRejecting(true);
      await api.patch(`/api/events/${eventId}/registrations/${rejectTarget.id}/reject`, { notes: rejectNotes });
      toast.success('Inscripción rechazada exitosamente');
      setRejectTarget(null);
      setRejectNotes('');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al rechazar la inscripción');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleMarkRefunded = async () => {
    if (!refundTarget) return;

    try {
      setIsMarkingRefunded(true);
      await api.patch(`/api/events/${eventId}/registrations/${refundTarget.id}/cancel`);
      toast.success('La entrada quedó marcada como reembolsada. No se envió dinero a ningún medio de pago.');
      setRefundTarget(null);
      await fetchData({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos marcar la entrada como reembolsada.'));
    } finally {
      setIsMarkingRefunded(false);
    }
  };

  const handleEditEmail = async (e) => {
    e.preventDefault();
    if (!editEmailTarget || !newEmail || !newEmail.includes('@')) {
      toast.error('Ingresá un correo válido');
      return;
    }
    try {
      setIsEditingEmail(true);
      await api.patch(`/api/events/${eventId}/registrations/${editEmailTarget.id}/email`, { email: newEmail });
      toast.success('Correo actualizado exitosamente');
      setEditEmailTarget(null);
      setNewEmail('');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al actualizar el correo');
    } finally {
      setIsEditingEmail(false);
    }
  };

  const handleExportParticipants = async () => {
    setExportingKey('participants-xlsx');
    try {
      const response = await api.get(`/api/events/${eventId}/exports/registrations`, {
        params: {
          search: search || undefined,
          status: filterStatus || undefined,
          format: 'xlsx',
        },
        responseType: 'blob',
      });
      downloadResponseFile(response, `participantes-${eventId}.xlsx`);
      toast.success('Participantes exportados correctamente.');
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'No se pudo exportar el reporte.'));
    } finally {
      setExportingKey('');
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const { data } = await api.post(`/api/events/${eventId}/imports/registrations`, formData);
      toast.success(data?.data?.message || 'Importación exitosa.');
      await fetchData();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'No se pudo importar el archivo.'));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const payRate = getPaymentRate(stats);

  const activeAddonLabel = addonFilterOptions.find(o => o.filterKey === filterAddon)?.label;
  const incidentCount = Number(stats?.failed || 0) + Number(stats?.refunded || 0) + Number(stats?.cancelled || 0) + Number(stats?.chargeback || 0);
  const availablePlaces = Math.max(Number(stats?.capacity || 0) - Number(stats?.paid || 0), 0);
  const allVisibleSelected = filteredRegistrations.length > 0
    && filteredRegistrations.every((registration) => selectedRegistrationIds.includes(registration.id));

  const toggleRegistrationSelection = (registrationId) => {
    setSelectedRegistrationIds((current) => (
      current.includes(registrationId)
        ? current.filter((id) => id !== registrationId)
        : [...current, registrationId]
    ));
  };

  const toggleVisibleSelection = () => {
    setSelectedRegistrationIds((current) => (
      allVisibleSelected
        ? current.filter((id) => !filteredRegistrations.some((registration) => registration.id === id))
        : [...new Set([...current, ...filteredRegistrations.map((registration) => registration.id)])]
    ));
  };

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* ── Header ── */}
        {/* ── Hero: panel de operación (Plano operativo) ── */}
        <section data-tour="step-7" className="relative mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
          <div aria-hidden="true" className="plano-grid pointer-events-none absolute inset-0 opacity-60" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_120%_at_0%_0%,rgba(34,185,130,0.10),transparent_55%)]" />
          <div className="relative p-5 md:p-7">
            <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <p className="eyebrow flex items-center gap-2 text-brand-text before:h-px before:w-6 before:bg-brand-primary before:content-['']">
                  Operación del evento{event?.name ? ` · ${event.name}` : ''}
                </p>
                <h1 className="mt-2 text-[1.75rem] font-extrabold leading-none tracking-tight text-text-primary sm:text-[2.25rem]">Inscripciones</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Gestioná asistentes, cobros y acreditaciones del evento.</p>
              </div>
              <div className="w-full shrink-0 md:w-auto">
                <RegistrationHeaderActions
                  canCreateManualRegistration={canCreateManualRegistration}
                  canUpdateRegistrations={canUpdateRegistrations}
                  canReadRegistrations={canReadRegistrations}
                  fileInputRef={fileInputRef}
                  handleImport={handleImport}
                  handleExportParticipants={handleExportParticipants}
                  isUploading={isUploading}
                  exportingKey={exportingKey}
                  onRegister={() => setIsManualRegistrationOpen(true)}
                />
              </div>
            </div>

            {stats && (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de inscripciones">
                {[
                  { label: 'Inscripciones pagadas', value: stats.paid ?? 0, icon: Users, zone: 'var(--color-zone-b)', valueClass: 'text-text-primary', bar: null, foot: 'en total' },
                  { label: 'Acreditados', value: stats.checked_in ?? 0, icon: ShieldCheck, zone: 'var(--color-zone-a)', valueClass: 'text-brand-text', bar: (Number(stats.paid) > 0 ? Math.round((Number(stats.checked_in) / Number(stats.paid)) * 100) : 0), foot: `${Number(stats.paid) > 0 ? Math.round((Number(stats.checked_in) / Number(stats.paid)) * 100) : 0}% de las pagadas` },
                  { label: 'Cobrados del total', value: `${payRate}%`, icon: CreditCard, zone: 'var(--color-zone-a)', valueClass: 'text-brand-text', bar: Number(payRate) || 0, foot: 'de las inscripciones' },
                  { label: 'Cupos disponibles', value: Number(stats.capacity) > 0 ? availablePlaces : '—', icon: Ticket, zone: 'var(--color-zone-c)', valueClass: 'text-text-primary', bar: (Number(stats.capacity) > 0 ? Math.min(100, Math.round((Number(stats.paid) / Number(stats.capacity)) * 100)) : null), foot: Number(stats.capacity) > 0 ? `de ${Number(stats.capacity).toLocaleString('es-AR')} de aforo` : 'sin cupo definido' },
                ].map(({ label, value, icon: Icon, zone, valueClass, bar, foot }) => (
                  <div key={label} className="relative overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated/70 p-4">
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: zone }} />
                    <Icon size={16} className="absolute right-4 top-4 opacity-70" style={{ color: zone }} aria-hidden="true" />
                    <p className="eyebrow pr-6">{label}</p>
                    <p className={`financial-value mt-2 text-[2.25rem] font-bold leading-none ${valueClass}`}>{value}</p>
                    {bar != null && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                        <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, bar))}%`, background: zone }} />
                      </div>
                    )}
                    <p className="mt-2 text-xs text-text-muted">{foot}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {event?.slug && <PublicEventLinkPanel
          slug={event.slug}
          status={event.status}
          registrationMode={createdEvent?.registrationMode || event.registration_mode}
          eventId={eventId}
          created={Boolean(createdEvent)}
          onDismiss={createdEvent ? () => navigate(location.pathname, { replace: true, state: null }) : undefined}
          className="mb-5"
        />}

        {/* ── Toolbar & filters ── */}
        <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex w-full flex-col gap-3 sm:flex-row xl:w-auto">
            <Input
              type="text"
              aria-label="Buscar inscripciones por nombre, email o DNI"
              placeholder="Buscar por nombre, email o DNI..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search size={19} className="text-text-secondary" aria-hidden="true" />}
              className="h-12 bg-input-background sm:w-[29rem]"
            />
            <Button
              variant="secondary"
              className={`h-12 shrink-0 px-5 ${isFilterDrawerOpen ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : ''}`}
              leftIcon={<SlidersHorizontal size={18} aria-hidden="true" />}
              onClick={() => setIsFilterDrawerOpen(true)}
            >
              Filtros {((filterStatus ? 1 : 0) + (filterAddon ? 1 : 0)) > 0 ? `(${((filterStatus ? 1 : 0) + (filterAddon ? 1 : 0))})` : ''}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 xl:ml-auto" role="tablist" aria-label="Estado de inscripciones">
            {[
              { label: 'Todos', status: '', count: stats?.total ?? paginationInfo.total ?? 0 },
              { label: 'Pendientes', status: 'pending', count: stats?.pending || 0 },
              { label: 'Con incidencia', status: 'incident', count: incidentCount },
            ].map((filter) => {
              const selected = filterStatus === filter.status;
              return (
                <button
                  key={filter.label}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilterStatus(filter.status)}
                  className={`inline-flex min-h-12 items-center gap-3 rounded-lg border px-4 text-sm font-semibold transition-colors ${selected ? 'border-brand-primary bg-brand-primary/10 text-brand-primary' : 'border-border bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary'}`}
                >
                  {filter.label}
                  <span className={`grid min-w-6 place-items-center rounded-full px-1.5 py-0.5 text-xs ${selected ? 'bg-brand-primary/20' : 'bg-input-background text-text-muted'}`}>{filter.count}</span>
                </button>
              );
            })}
          </div>
          {Number(stats?.failed || 0) > 0 && (
            <button
              type="button"
              onClick={() => setFilterStatus('failed')}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-danger/60 px-4 text-sm font-semibold text-danger transition-colors hover:bg-danger/10"
            >
              <CircleAlert size={18} aria-hidden="true" />
              {stats.failed} pago{Number(stats.failed) === 1 ? '' : 's'} fallido{Number(stats.failed) === 1 ? '' : 's'}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mb-8 overflow-hidden rounded-xl border border-border bg-surface">
          {(filterStatus || filterAddon) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-background px-5 py-3">
              <span className="mr-2 text-xs font-medium text-text-muted">Filtros activos:</span>
              {filterStatus && (
                <FilterChip label="Estado" value={getStatusLabel(filterStatus)} onRemove={() => setFilterStatus('')} />
              )}
              {filterAddon && (
                <FilterChip label="Adicional" value={activeAddonLabel} onRemove={() => setFilterAddon('')} />
              )}
              <button 
                className="text-xs text-brand-primary hover:text-brand-green/80 font-medium ml-2"
                onClick={() => { setFilterStatus(''); setFilterAddon(''); }}
              >
                Limpiar todos
              </button>
            </div>
          )}

          {/* ── Table ── */}
          <div className="p-0 overflow-x-auto bg-background" style={{ minHeight: '400px' }}>
            {loading && filteredRegistrations.length === 0 ? (
              <div className="p-6">
                <TableSkeleton rows={6} columns={7} />
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center h-64 text-danger">
                <AlertCircle size={32} className="mb-4 text-semantic-error/70" />
                <p className="mb-4 font-medium text-text-primary">{loadError}</p>
                <Button variant="secondary" onClick={() => void fetchData()} leftIcon={<RefreshCw size={15} />}>
                  Reintentar
                </Button>
              </div>
            ) : filteredRegistrations.length === 0 ? (
              <EmptyState 
                icon={Users} 
                title="No hay inscripciones" 
                message={debouncedSearch || filterAddon || filterStatus ? "No encontramos asistentes con los filtros seleccionados." : "Aún no hay inscripciones para este evento. Cuando alguien se registre, aparecerá en esta tabla de forma automática."}
                compact={false}
              />
            ) : (
              <div ref={parentRef} className="w-full overflow-auto custom-scrollbar" style={{ height: 'calc(100vh - 450px)', minHeight: '370px' }}>
                <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-surface shadow-sm">
                    <tr>
                      <th className="w-14 border-b border-border px-5 py-3"><input type="checkbox" aria-label="Seleccionar todas las inscripciones visibles" checked={allVisibleSelected} onChange={toggleVisibleSelection} className="h-5 w-5 rounded border-border bg-input-background accent-brand-primary" /></th>
                      <th className="eyebrow w-[30%] border-b border-border px-5 py-3 text-left">Persona</th>
                      <th className="eyebrow w-[18%] border-b border-border px-5 py-3 text-left">Estado de pago</th>
                      <th className="eyebrow w-[17%] border-b border-border px-5 py-3 text-left">Acreditación</th>
                      <th className="eyebrow w-[16%] border-b border-border px-5 py-3 text-left">Origen</th>
                      <th className="eyebrow w-[16%] border-b border-border px-5 py-3 text-left">Fecha</th>
                      <th className="w-16 border-b border-border px-5 py-3"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rowVirtualizer.getVirtualItems().length > 0 && (
                      <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                    )}
                    {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                      const reg = filteredRegistrations[virtualRow.index];
                      const badge = PAY_STATUS[reg.payment_status] || PAY_STATUS.pending;
                      const source = getRegistrationPaymentOriginLabel(reg, event?.registration_form_schema);
                      const OriginIcon = getOriginIcon(source);
                      const isSelected = selectedRegistrationIds.includes(reg.id);
                      return (
                        <tr
                          key={virtualRow.index}
                          ref={rowVirtualizer.measureElement}
                          data-index={virtualRow.index}
                          className={`group border-b border-border-subtle transition-colors duration-150 last:border-b-0 ${isSelected ? 'bg-brand-primary/5' : 'hover:bg-surface-hover'}`}
                        >
                          <td className="px-5 py-3"><input type="checkbox" aria-label={`Seleccionar a ${reg.full_name}`} checked={isSelected} onChange={() => toggleRegistrationSelection(reg.id)} className="h-5 w-5 rounded border-border bg-input-background accent-brand-primary" /></td>
                          <td className="px-5 py-3"><div className="flex items-center gap-3"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ${avatarTones[virtualRow.index % avatarTones.length]}`}>{getInitials(reg.full_name)}</span><div className="min-w-0"><p className="truncate font-semibold text-text-primary">{reg.full_name}</p><p className="mt-0.5 truncate text-xs text-text-secondary">{reg.email}</p></div></div></td>
                          <td className="px-5 py-3"><Badge variant={badge.variant} className="gap-1.5 px-3 py-1"><ShieldCheck size={14} aria-hidden="true" />{badge.label}</Badge></td>
                          <td className="px-5 py-3">{reg.checked_in ? <Badge variant="success" className="gap-1.5 px-3 py-1"><CheckCircle size={14} aria-hidden="true" />Acreditado</Badge> : <Badge variant="neutral" className="gap-1.5 px-3 py-1"><AlertCircle size={14} aria-hidden="true" />Pendiente</Badge>}</td>
                          <td className="px-5 py-3"><span className="inline-flex items-center gap-2 text-sm text-text-secondary"><OriginIcon size={16} aria-hidden="true" />{source}</span></td>
                          <td className="px-5 py-3 text-sm text-text-secondary">{new Date(reg.created_at).toLocaleString('es-AR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                          <td className="px-5 py-3 text-right">
                            <DropdownMenu
                              trigger={<Button variant="ghost" size="compact" className="h-10 w-10 p-0" aria-label={`Acciones para ${reg.full_name}`}><Ellipsis size={20} aria-hidden="true" /></Button>}
                            >
                                <DropdownItem icon={<Eye size={16} />} onClick={() => setDetailsTarget(reg)}>Ver detalles</DropdownItem>
                                {canUpdateRegistrations && !['paid', 'refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback', 'failed'].includes(reg.payment_status) && <DropdownItem icon={<CheckCircle size={16} />} onClick={() => setConfirmPaymentTarget(reg)}>Aprobar pago</DropdownItem>}
                                  {canUpdateRegistrations && reg.payment_status === 'paid' && (
                                    <DropdownItem icon={<QrCode size={16} />} onClick={() => handleRequestResendQr(reg)} disabled={resendingId === reg.id}>
                                      {resendingId === reg.id ? 'Reenviando QR…' : 'Reenviar QR'}
                                    </DropdownItem>
                                  )}
                                  {user?.role === 'owner' && (
                                    <DropdownItem icon={<Mail size={16} />} onClick={() => setEditEmailTarget(reg)}>Editar Correo</DropdownItem>
                                  )}
                                  {canUpdateRegistrations && reg.payment_status !== 'failed' && (
                                    <DropdownItem icon={<XCircle size={16} />} onClick={() => setRejectTarget(reg)}>
                                      <span className="text-danger">Rechazar</span>
                                    </DropdownItem>
                                  )}
                                  {canCancelRegistrations && reg.payment_status === 'paid' && !reg.checked_in && (
                                    <DropdownItem icon={<Undo2 size={16} />} onClick={() => setRefundTarget(reg)}>
                                      Marcar como reembolsada
                                    </DropdownItem>
                                  )}
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                    {rowVirtualizer.getVirtualItems().length > 0 && (
                      <tr style={{ height: `${rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1].end}px` }} />
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          
          {/* Pagination */}
          {paginationInfo.pages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-surface-elevated">
              <div className="text-xs text-text-secondary">
                Mostrando <span className="font-semibold text-text-primary">{registrations.length}</span> de <span className="font-semibold text-text-primary">{paginationInfo.total}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="compact" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || loading}>
                  <ChevronLeft size={16} />
                </Button>
                <div className="px-3 py-1 text-sm font-medium text-text-primary">
                  {page} / {paginationInfo.pages}
                </div>
                <Button variant="outline" size="compact" onClick={() => setPage(p => Math.min(paginationInfo.pages, p + 1))} disabled={page === paginationInfo.pages || loading}>
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* ── Modals & Drawers ── */}

        <FilterDrawer
          isOpen={isFilterDrawerOpen}
          onClose={() => setIsFilterDrawerOpen(false)}
          onClear={() => { setFilterStatus(''); setFilterAddon(''); }}
          title="Filtrar inscripciones"
        >
          {stats && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Estado de pago</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full bg-input-background border border-border rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                <option value="">Todos los estados</option>
                <option value="paid">Pagados</option>
                <option value="pending">Pendientes</option>
                <option value="incident">Con incidencia</option>
                <option value="failed">Fallidos</option>
                <option value="refunded">Reembolsadas</option>
                <option value="manual_approved">Aprobados manuales</option>
              </select>
            </div>
          )}

          {addonFilterOptions.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Adicionales / Tipo</label>
              <select
                value={filterAddon}
                onChange={(e) => setFilterAddon(e.target.value)}
                className="w-full bg-input-background border border-border rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                <option value="">Todos los adicionales</option>
                {addonFilterOptions.map(opt => (
                  <option key={opt.filterKey} value={opt.filterKey}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}
        </FilterDrawer>

        {resendTarget && (
          <ConfirmDialog
            title="Reenviar QR"
            message={`¿Querés reenviar el QR de "${resendTarget.full_name}" a ${resendTarget.email}? Esta acción no modifica la inscripción.`}
            confirmLabel="Sí, reenviar"
            confirmVariant="primary"
            loading={resendingId === resendTarget.id}
            onConfirm={handleConfirmResendQr}
            onClose={() => setResendTarget(null)}
          />
        )}

        <Dialog
          isOpen={!!rejectTarget}
          onClose={() => { setRejectTarget(null); setRejectNotes(''); }}
          title="Rechazar Inscripción"
        >
          <form onSubmit={handleReject} className="space-y-4">
            <p className="text-sm text-text-secondary">
              ¿Estás seguro que querés rechazar la inscripción de <span className="font-semibold text-text-primary">{rejectTarget?.full_name}</span>?
              Esta acción marcará la inscripción como fallida.
            </p>
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Motivo (Opcional)</label>
              <textarea
                value={rejectNotes}
                onChange={(e) => setRejectNotes(e.target.value)}
                placeholder="Ej: Pago no recibido, spam..."
                className="w-full h-24 bg-input-background border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30 resize-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => { setRejectTarget(null); setRejectNotes(''); }}>Cancelar</Button>
              <Button type="submit" variant="primary" className="bg-danger hover:bg-semantic-error/90 text-white border-none" isLoading={isRejecting}>Rechazar Inscripción</Button>
            </div>
          </form>
        </Dialog>

        {refundTarget && (
          <ConfirmDialog
            title="Marcar como reembolsada"
            message={`Vas a registrar que la entrada de "${refundTarget.full_name}" fue reembolsada. Esto solo actualiza el estado interno: no envía dinero ni inicia un reembolso con Mercado Pago u otro medio de pago.`}
            confirmLabel="Marcar como reembolsada"
            confirmVariant="danger"
            loading={isMarkingRefunded}
            onConfirm={handleMarkRefunded}
            onClose={() => setRefundTarget(null)}
          />
        )}

        <Dialog
          isOpen={!!editEmailTarget}
          onClose={() => { setEditEmailTarget(null); setNewEmail(''); }}
          title="Editar Correo del Participante"
        >
          <form onSubmit={handleEditEmail} className="space-y-4">
            <div className="p-3 bg-semantic-info/10 text-info rounded-lg text-sm border border-semantic-info/20 mb-4">
              <strong>Atención:</strong> Si esta inscripción ya estaba pagada, se enviará el código QR automáticamente al nuevo correo ingresado.
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Nuevo Correo</label>
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder={editEmailTarget?.email}
                required
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => { setEditEmailTarget(null); setNewEmail(''); }}>Cancelar</Button>
              <Button type="submit" variant="primary" isLoading={isEditingEmail}>Guardar</Button>
            </div>
          </form>
        </Dialog>
        
        <PaymentConfirmationModal
          isOpen={!!confirmPaymentTarget}
          onClose={() => setConfirmPaymentTarget(null)}
          onConfirm={(id) => {
             handleMarkPaid(id);
             setConfirmPaymentTarget(null);
          }}
          registration={confirmPaymentTarget}
          eventName={stats?.event_name}
          eventPrice={confirmPaymentTarget?.ticket_price || stats?.event_price}
          currentUser={user}
          loading={markingId !== null}
        />
        
        <RegistrationDetailsModal
          registration={detailsTarget}
          event={event}
          isOpen={!!detailsTarget}
          onClose={() => setDetailsTarget(null)}
          onRefunded={() => {
            setDetailsTarget(null);
            void fetchData({ silent: true });
          }}
        />

        <ManualRegistrationModal
          eventId={eventId}
          registrationFormSchema={event?.registration_form_schema}
          eventName={stats?.event_name}
          eventPrice={stats?.event_price}
          isOpen={isManualRegistrationOpen}
          onClose={() => setIsManualRegistrationOpen(false)}
          onCreated={() => { void fetchData({ silent: true }); }}
        />
      </main>
    </div>
  );
}
