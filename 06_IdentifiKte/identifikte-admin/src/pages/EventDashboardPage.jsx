import { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle, Download, RefreshCw, Search, Users, Upload, FileText, FileSpreadsheet, ChevronLeft, ChevronRight, SlidersHorizontal, Eye, QrCode, MoreVertical, XCircle, Mail, Undo2 } from 'lucide-react';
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
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import RegistrationDetailsModal from '../components/data/RegistrationDetailsModal';
import PaymentConfirmationModal from '../components/data/PaymentConfirmationModal';
import ManualRegistrationModal from '../components/registrations/ManualRegistrationModal';
import { useVirtualizer } from '@tanstack/react-virtual';
import { StatStrip } from '../components/ui/StatStrip';
import { PageHeader } from '../components/ui/PageHeader';
import { FilterDrawer, FilterChip } from '../components/ui/FilterDrawer';
import {
  filterRegistrationsByAddon,
  getAddonFilterOptions,
  getPaymentRate,
  getStatusLabel,
} from '../utils/eventDashboardFilters';
import { getRegistrationPaymentOriginLabel } from '../utils/registrationPaymentOrigin';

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

export default function EventDashboardPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState(null);
  const [event, setEvent] = useState(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterAddon, setFilterAddon] = useState('');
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
  const { status: exportsEntitlementStatus, allowed: canAdvancedExports } = useFeatureEntitlement(eventId, 'ADVANCED_EXPORTS');
  const showActions = canUpdateRegistrations || canCancelRegistrations;
  
  const hasTicketType = useMemo(() => {
    return event?.registration_form_schema?.some?.(s => s?.fields?.some?.(f => f.key === 'ticket_type')) || false;
  }, [event]);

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
        })
      ];

      const statsIndex = canReadStats ? promises.push(api.get(`/api/events/${eventId}/stats`)) - 1 : -1;
      const formSchemaIndex = canManageForm ? promises.push(api.get(`/api/events/${eventId}/form-schema`)) - 1 : -1;

      const results = await Promise.allSettled(promises);

      const regRes = results[0];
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

  const handleExport = async (resource, format, extraParams = {}) => {
    const key = `${resource}-${format}`;
    setExportingKey(key);
    try {
      const response = await api.get(`/api/events/${eventId}/exports/${resource}`, {
        params: {
          search: search || undefined,
          status: filterStatus || undefined,
          format,
          ...extraParams,
        },
        responseType: 'blob',
      });
      downloadResponseFile(response, `${resource}-${eventId}.${format}`);
      toast.success(`Exportación de ${resource} generada.`);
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

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* ── Header ── */}
        <div data-tour="step-7">
          <PageHeader
            title="Inscripciones"
          subtitle="Gestión de asistentes del evento"
          actions={
            <div className="flex items-center gap-3">
              {canCreateManualRegistration && (
                <Button
                  variant="primary"
                  className="h-11 px-4 gap-2 bg-[#00E887] text-[#063C2D] hover:bg-[#00E887]/90 border-none transition-all rounded-lg font-semibold shadow-none"
                  onClick={() => setIsManualRegistrationOpen(true)}
                >
                  <Users size={18} /> <span className="hidden sm:inline">Registrar asistente</span><span className="sm:hidden">Registrar</span>
                </Button>
              )}
              {canUpdateRegistrations && (
                <>
                  <input
                    type="file"
                    accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleImport}
                  />
                  <Button
                    variant="secondary"
                    className="h-11 px-4 gap-2 bg-input-background border-border text-text-primary hover:bg-[#303538] transition-all rounded-lg font-medium border"
                    leftIcon={<Upload size={18} className="text-text-secondary" />}
                    onClick={() => fileInputRef.current?.click()}
                    isLoading={isUploading}
                    disabled={isUploading || Boolean(exportingKey)}
                  >
                    Importar
                  </Button>
                </>
              )}
              {canReadRegistrations && (
                <DropdownMenu
                  trigger={
                    <Button
                      variant="primary"
                      className="h-11 px-4 gap-2 bg-[#00E887] text-[#063C2D] hover:bg-[#00E887]/90 border-none transition-all rounded-lg font-semibold shadow-none"
                      leftIcon={<Download size={18} />}
                      isLoading={Boolean(exportingKey)}
                      disabled={isUploading || Boolean(exportingKey)}
                    >
                      Exportar
                    </Button>
                  }
                >
                  <div className="px-3 py-2 text-xs font-bold text-text-muted uppercase tracking-wider">Inscripciones</div>
                  <DropdownItem icon={<FileText size={16} />} onClick={() => handleExport('registrations', 'csv')}>Exportar CSV</DropdownItem>
                  <DropdownItem icon={<FileSpreadsheet size={16} />} onClick={() => exportsEntitlementStatus === 'ready' && !canAdvancedExports ? navigate('/settings/billing') : handleExport('registrations', 'xlsx')}>Exportar XLSX {exportsEntitlementStatus === 'ready' && !canAdvancedExports ? '· PRO' : ''}</DropdownItem>
                  <div className="h-px bg-border-subtle my-1"></div>
                  <div className="px-3 py-2 text-xs font-bold text-text-muted uppercase tracking-wider">Pagos Completados</div>
                  <DropdownItem icon={<FileText size={16} />} onClick={() => handleExport('payments', 'csv', { status: 'paid' })}>Exportar CSV</DropdownItem>
                  <DropdownItem icon={<FileSpreadsheet size={16} />} onClick={() => exportsEntitlementStatus === 'ready' && !canAdvancedExports ? navigate('/settings/billing') : handleExport('payments', 'xlsx', { status: 'paid' })}>Exportar XLSX {exportsEntitlementStatus === 'ready' && !canAdvancedExports ? '· PRO' : ''}</DropdownItem>
                </DropdownMenu>
              )}
            </div>
          }
        />
        </div>

        {/* ── Metrics ── */}
        {stats && (
          <div className="mb-6 space-y-3">
            <StatStrip
              compact
              items={[
                { label: 'Entradas emitidas', value: stats.paid ?? 0, meta: 'Ventas, manuales y cortesías válidas', icon: Users, color: 'default' },
                { label: 'Pagadas con importe', value: stats.sold ?? 0, meta: 'Ventas con monto registrado', icon: CheckCircle, color: 'success' },
                { label: 'Presentes', value: stats.checked_in ?? 0, meta: `${stats.pending_checkin ?? Math.max(Number(stats.paid || 0) - Number(stats.checked_in || 0), 0)} pendientes de ingreso`, icon: CheckCircle, color: 'info' },
                ...(Number(stats.capacity) > 0 ? [{ label: 'Capacidad', value: `${stats.paid ?? 0}/${stats.capacity}`, meta: `${Math.round((Number(stats.paid || 0) / Number(stats.capacity)) * 100)}% utilizada`, icon: Users, color: 'default' }] : []),
              ]}
            />

            <div className="rounded-xl border border-border bg-background px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">Estado de cobros</h2>
                <span className="text-xs text-text-muted" title="Entradas pagadas sobre el total de registros del evento">Tasa de pago: {payRate}%</span>
              </div>
              <div className="mt-2 grid grid-cols-1 divide-y divide-border-subtle text-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="py-1 sm:px-4 sm:py-0"><span className="text-xs text-text-muted">Pendientes</span><strong className={`ml-2 font-semibold ${Number(stats.pending || 0) > 0 ? 'text-warning' : 'text-text-muted'}`}>{stats.pending ?? 0}</strong></div>
                <div className="py-1 sm:px-4 sm:py-0"><span className="text-xs text-text-muted">Fallidas</span><strong className={`ml-2 font-semibold ${Number(stats.failed || 0) > 0 ? 'text-danger' : 'text-text-muted'}`}>{stats.failed ?? 0}</strong></div>
                <div className="py-1 sm:px-4 sm:py-0"><span className="text-xs text-text-muted">Reembolsadas / canceladas</span><strong className="ml-2 font-semibold text-text-muted">{Number(stats.refunded || 0) + Number(stats.cancelled || 0)}</strong></div>
              </div>
            </div>

            {stats.paid_by_source && Object.keys(stats.paid_by_source).length > 0 && (
              <details className="rounded-xl border border-border bg-surface px-4 py-3">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-text-secondary">Medio de pago de entradas emitidas</summary>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  {Object.entries(stats.paid_by_source).map(([source, count]) => (
                    <div key={source} className="rounded-lg border border-border-subtle bg-background px-3 py-2">
                      <div className="text-xs text-text-muted">{{ provider: 'Mercado Pago', bank_transfer: 'Transferencia', manual: 'Manual', complimentary: 'Cortesía', unknown: 'Sin determinar' }[source] || 'Sin determinar'}</div>
                      <div className="mt-1 font-bold text-text-primary">{count}</div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        {/* ── Toolbar & Filters ── */}
        <div className="bg-surface border border-border rounded-xl overflow-hidden mb-8">
          <div className="p-4 border-b border-border-subtle flex flex-col md:flex-row md:items-center gap-4 justify-between bg-surface-elevated">
            
            {/* Status Tabs (Desktop) */}
            <div className="hidden md:flex bg-input-background p-1 rounded-lg border border-border overflow-x-auto">
              {[['', 'Todos'], ...(stats ? [['paid', 'Pagados'], ['pending', 'Pendientes'], ['failed', 'Fallidos'], ['refunded', 'Reembolsadas'], ['manual_approved', 'Aprobados manuales']] : [])].map(([val, lbl]) => (
                <button
                  key={val}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors duration-150 ${
                    filterStatus === val 
                      ? 'bg-surface text-text-primary shadow-sm border border-border' 
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay/50 border border-transparent'
                  }`}
                  onClick={() => setFilterStatus(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 w-full md:w-auto">
              <div className="flex-1 md:w-72">
                <Input
                  type="text"
                  placeholder="Buscar por nombre o email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  leftIcon={<Search size={18} className="text-text-secondary" />}
                  className="bg-background border-border focus:border-[#00E887] text-text-primary h-11"
                />
              </div>
              <Button 
                variant="secondary" 
                className={`shrink-0 h-11 px-4 gap-2 transition-all rounded-[10px] font-medium border ${isFilterDrawerOpen ? 'bg-[#303538] border-border text-white shadow-inner' : 'bg-input-background border-border text-text-primary hover:bg-[#303538]'}`}
                leftIcon={<SlidersHorizontal size={18} className={isFilterDrawerOpen ? "text-brand-primary" : "text-text-secondary"} />}
                onClick={() => setIsFilterDrawerOpen(true)}
              >
                Filtros {((filterStatus ? 1 : 0) + (filterAddon ? 1 : 0)) > 0 ? `(${((filterStatus ? 1 : 0) + (filterAddon ? 1 : 0))})` : ''}
              </Button>
            </div>
          </div>

          {/* Active Filters Bar (if any) */}
          {(filterStatus || filterAddon) && (
            <div className="px-5 py-3 border-b border-border-subtle bg-background flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-text-muted uppercase tracking-wider mr-2">Filtros activos:</span>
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
                <TableSkeleton rows={6} columns={hasTicketType ? 8 : 7} />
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
              <div
                ref={parentRef}
                className="w-full overflow-auto custom-scrollbar"
                style={{ height: 'calc(100vh - 350px)' }}
              >
                <table className="w-full text-sm text-left border-collapse table-fixed">
                  <thead className="sticky top-0 bg-surface z-10 shadow-sm">
                    <tr>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap w-[40%] md:w-[20%]">Nombre</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden md:table-cell w-[20%]">Contacto</th>
                      {hasTicketType && <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden lg:table-cell w-[12%]">Tipo</th>}
                      {stats && <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden md:table-cell w-[10%]">Estado</th>}
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden lg:table-cell w-[12%]">Origen</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap text-center hidden md:table-cell w-[8%]">Check-in</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden xl:table-cell w-[10%]">Fecha</th>
                      {showActions && <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap text-right w-[60%] md:w-[20%] md:min-w-[200px]">Acciones</th>}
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
                      return (
                        <tr
                          key={virtualRow.index}
                          ref={rowVirtualizer.measureElement}
                          data-index={virtualRow.index}
                          className="group hover:bg-surface-hover transition-colors duration-150 border-b border-border-subtle last:border-b-0"
                        >
                          <td className="px-5 py-4">
                            <div className="font-semibold text-text-primary mb-0.5">{reg.full_name}</div>
                            {/* Mobile only elements */}
                            <div className="md:hidden mt-2 space-y-2">
                              <div className="text-xs font-mono text-text-secondary">{reg.email}</div>
                              <div className="flex items-center gap-2">
                                {stats && <Badge variant={badge.variant}>{badge.label}</Badge>}
                                <Badge variant="neutral">{source}</Badge>
                                {reg.checked_in && <Badge variant="success">Check-in</Badge>}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 hidden md:table-cell">
                            <div className="text-sm text-text-primary">{reg.email}</div>
                            {reg.phone && <div className="text-xs text-text-muted mt-0.5">{reg.phone}</div>}
                          </td>
                          {hasTicketType && (
                            <td className="px-5 py-4 hidden lg:table-cell">
                              <span className="text-text-secondary">{reg.ticket_type || '-'}</span>
                            </td>
                          )}
                          {stats && (
                            <td className="px-5 py-4 hidden md:table-cell">
                              <Badge variant={badge.variant}>{badge.label}</Badge>
                            </td>
                          )}
                          <td className="px-5 py-4 hidden lg:table-cell">
                            <Badge variant="neutral">{source}</Badge>
                          </td>
                          <td className="px-5 py-4 text-center hidden md:table-cell">
                            {reg.checked_in
                              ? <div className="inline-flex bg-semantic-success/10 text-success p-1 rounded-full"><CheckCircle size={16} /></div>
                              : <span className="text-text-muted text-xs font-medium">-</span>}
                          </td>
                          <td className="px-5 py-4 text-text-secondary hidden xl:table-cell">
                            {new Date(reg.created_at).toLocaleDateString('es-AR')}
                          </td>
                          {showActions && (
                            <td className="px-5 py-4 text-right">
                              <div className="flex justify-end items-center gap-3 md:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-fast pr-1">
                                <Button
                                  variant="secondary"
                                  size="compact"
                                  className="gap-2 bg-input-background hover:bg-[#303538] border-border text-text-primary shadow-sm transition-all rounded-[8px] h-9 px-3.5"
                                  onClick={() => setDetailsTarget(reg)}
                                >
                                  <Eye size={15} className="text-text-secondary" />
                                  <span className="hidden lg:inline text-[13px] font-semibold">Detalles</span>
                                </Button>
                                {canUpdateRegistrations && !['paid', 'refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback', 'failed'].includes(reg.payment_status) && (
                                  <Button
                                    variant="primary"
                                    size="compact"
                                    className="gap-2 bg-[#00E887] hover:bg-[#00E887]/80 text-[#063C2D] shadow-sm transition-all border-none rounded-[8px] h-9 px-3.5"
                                    onClick={() => setConfirmPaymentTarget(reg)}
                                    isLoading={markingId === reg.id}
                                  >
                                    <CheckCircle size={15} />
                                    <span className="hidden lg:inline text-[13px] font-semibold">Aprobar</span>
                                  </Button>
                                )}
                                {canUpdateRegistrations && reg.payment_status === 'paid' && (
                                  <Button
                                    variant="outline"
                                    size="compact"
                                    className="gap-2 bg-input-background hover:bg-[#00E887]/10 border-border hover:border-[#00E887]/40 text-text-primary hover:text-[#00E887] transition-all shadow-sm rounded-[8px] h-9 px-3.5"
                                    onClick={() => handleRequestResendQr(reg)}
                                    isLoading={resendingId === reg.id}
                                  >
                                    <QrCode size={15} />
                                    <span className="hidden lg:inline text-[13px] font-semibold">QR</span>
                                  </Button>
                                )}
                                <DropdownMenu
                                  trigger={
                                    <Button variant="secondary" size="compact" className="h-9 w-9 p-0 rounded-[8px] bg-input-background hover:bg-[#303538] border-border text-text-secondary flex items-center justify-center">
                                      <MoreVertical size={16} />
                                    </Button>
                                  }
                                >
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
                              </div>
                            </td>
                          )}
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
          isOpen={isManualRegistrationOpen}
          onClose={() => setIsManualRegistrationOpen(false)}
          onCreated={() => { void fetchData({ silent: true }); }}
        />
      </main>
    </div>
  );
}
