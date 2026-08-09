import { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { validateFile } from '../utils/fileValidation';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle, Clock, Download, RefreshCw, Search, Users, ExternalLink, Upload, FileText, FileSpreadsheet, ChevronLeft, ChevronRight } from 'lucide-react';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { hasPermission } from '../utils/access';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { Loader } from '../components/ui/Loader';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { useDebounce } from '../hooks/useDebounce';
import RegistrationDetailsModal from '../components/data/RegistrationDetailsModal';
import PaymentConfirmationModal from '../components/data/PaymentConfirmationModal';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEventDashboardData } from '../hooks/useEventDashboardData';

const PAY_STATUS = {
  paid:    { label: 'Pagado',   variant: 'success' },
  pending: { label: 'Pendiente', variant: 'warning' },
  failed:  { label: 'Fallido',   variant: 'error' },
  refunded:{ label: 'Reembolso', variant: 'error' },
};

const getErrorMessage = (err, fallback) =>
  err?.response?.data?.error?.message || fallback;

export default function EventDashboardPage() {
  const { eventId } = useParams();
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
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const parentRef = useRef(null);
  const canUpdateRegistrations = hasPermission(user?.permissions, 'registrations.update');
  const canReadRegistrations = hasPermission(user?.permissions, 'registrations.read');
  const canReadStats = hasPermission(user?.permissions, 'event.stats.read');
  const canManageForm = hasPermission(user?.permissions, 'event.form.manage');
  const showActions = canUpdateRegistrations;
  
  const hasTicketType = useMemo(() => {
    return event?.registration_form_schema?.some?.(s => s?.fields?.some?.(f => f.key === 'ticket_type')) || false;
  }, [event]);

  // Extract filterable addon fields (select/radio with options, checkbox with price/limit)
  const addonFilterOptions = useMemo(() => {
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
  }, [event?.registration_form_schema]);

  // Filter registrations by selected addon option
  const filteredRegistrations = useMemo(() => {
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
  }, [registrations, filterAddon]);

  const rowVirtualizer = useVirtualizer({
    count: filteredRegistrations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64, // Altura estimada de la fila
    overscan: 5,
  });

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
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
        setRegistrations(regRes.value.data.data.registrations);
        if (regRes.value.data.data.pagination) {
          setPaginationInfo(regRes.value.data.data.pagination);
        }
      } else {
        const message = getErrorMessage(regRes.reason, 'No pudimos cargar las inscripciones.');
        setRegistrations([]);
        setLoadError(message);
        toast.error(message);
      }

      if (statsRes) {
        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value.data.data);
        } else {
          toast.error(getErrorMessage(statsRes.reason, 'No pudimos cargar las estadisticas del evento.'));
        }
      }
      
      if (eventRes && eventRes.status === 'fulfilled') {
        setEvent({ registration_form_schema: eventRes.value.data.data.registrationFormSchema });
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [eventId, debouncedSearch, filterStatus, page, toast]);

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
    if (!resendTarget) {
      return;
    }

    setResendingId(resendTarget.id);
    try {
      await api.post(`/api/events/${eventId}/registrations/${resendTarget.id}/resend-qr`, {});
      toast.success('QR reenviado correctamente.');
      setResendTarget(null);
      await fetchData({ silent: true });
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'No se pudo reenviar el QR.'));
    } finally {
      setResendingId(null);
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

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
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

  const payRate = stats
    ? Math.round((parseInt(stats.paid) / Math.max(parseInt(stats.total), 1)) * 100)
    : 0;

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Inscripciones</h1>
            <p className="text-text-secondary mt-1">Gestión de asistentes del evento</p>
          </div>
          <div className="flex flex-wrap gap-2">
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
                  size="compact"
                  leftIcon={<Upload size={15} />}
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
                    size="compact"
                    leftIcon={<Download size={15} />}
                    isLoading={Boolean(exportingKey)}
                    disabled={isUploading || Boolean(exportingKey)}
                  >
                    Exportar
                  </Button>
                }
              >
                <div className="px-3 py-2 text-xs font-bold text-text-tertiary uppercase tracking-wider">Inscripciones</div>
                <DropdownItem 
                  icon={<FileText size={16} />} 
                  onClick={() => handleExport('registrations', 'csv')}
                >
                  Exportar CSV
                </DropdownItem>
                <DropdownItem 
                  icon={<FileSpreadsheet size={16} />} 
                  onClick={() => handleExport('registrations', 'xlsx')}
                >
                  Exportar XLSX
                </DropdownItem>
                
                <div className="h-px bg-border-subtle my-1"></div>
                <div className="px-3 py-2 text-xs font-bold text-text-tertiary uppercase tracking-wider">Pagos Completados</div>
                <DropdownItem 
                  icon={<FileText size={16} />} 
                  onClick={() => handleExport('payments', 'csv', { status: 'paid' })}
                >
                  Exportar CSV
                </DropdownItem>
                <DropdownItem 
                  icon={<FileSpreadsheet size={16} />} 
                  onClick={() => handleExport('payments', 'xlsx', { status: 'paid' })}
                >
                  Exportar XLSX
                </DropdownItem>
              </DropdownMenu>
            )}
          </div>
        </div>

        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 mb-10">
              <Card elevated hover className="group border border-border-subtle hover:border-brand-primary/30 hover:shadow-md transition-all duration-300 bg-surface-base">
                <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-sm font-medium text-text-secondary tracking-wide">TOTAL</span>
                    <div className="p-2 rounded-lg bg-brand-primary/10 text-brand-primary">
                      <Users size={20} strokeWidth={2} />
                    </div>
                  </div>
                  <div>
                    <span className="text-4xl font-bold text-text-primary tracking-tight">{stats.total}</span>
                  </div>
                </CardContent>
              </Card>
            
            {Number(stats.event_price) > 0 && (
              <Card elevated hover className="group border border-border-subtle hover:border-semantic-success/30 hover:shadow-md transition-all duration-300 bg-surface-base">
                <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-sm font-medium text-text-secondary tracking-wide">PAGADOS</span>
                    <div className="p-2 rounded-lg bg-semantic-success/10 text-semantic-success">
                      <CheckCircle size={20} strokeWidth={2} />
                    </div>
                  </div>
                  <div>
                    <span className="text-4xl font-bold text-text-primary tracking-tight">{stats.paid}</span>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {Number(stats.event_price) > 0 && (
              <Card elevated hover className="group border border-border-subtle hover:border-semantic-warning/30 hover:shadow-md transition-all duration-300 bg-surface-base">
                <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-sm font-medium text-text-secondary tracking-wide">PENDIENTES</span>
                    <div className="p-2 rounded-lg bg-semantic-warning/10 text-semantic-warning">
                      <Clock size={20} strokeWidth={2} />
                    </div>
                  </div>
                  <div>
                    <span className="text-4xl font-bold text-text-primary tracking-tight">{stats.pending}</span>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {Number(stats.event_price) > 0 && (
              <Card elevated hover className="group border border-border-subtle hover:border-semantic-error/30 hover:shadow-md transition-all duration-300 bg-surface-base">
                <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-sm font-medium text-text-secondary tracking-wide">FALLIDOS</span>
                    <div className="p-2 rounded-lg bg-semantic-error/10 text-semantic-error">
                      <AlertCircle size={20} strokeWidth={2} />
                    </div>
                  </div>
                  <div>
                    <span className="text-4xl font-bold text-text-primary tracking-tight">{stats.failed}</span>
                  </div>
                </CardContent>
              </Card>
            )}
            
            <Card elevated hover className="group border border-border-subtle hover:border-semantic-info/30 hover:shadow-md transition-all duration-300 bg-surface-base">
              <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
                <div className="flex items-start justify-between mb-2">
                  <span className="text-sm font-medium text-text-secondary tracking-wide">PRESENTES</span>
                  <div className="p-2 rounded-lg bg-semantic-info/10 text-semantic-info">
                    <CheckCircle size={20} strokeWidth={2} />
                  </div>
                </div>
                <div>
                  <span className="text-4xl font-bold text-text-primary tracking-tight">{stats.checked_in}</span>
                </div>
              </CardContent>
            </Card>
            
            {Number(stats.event_price) > 0 && (
              <div className="col-span-2 lg:col-span-5 bg-surface-elevated shadow-sm border border-border-subtle rounded-2xl p-5 flex items-center gap-6">
                <span className="text-sm font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap">Tasa de pago</span>
                <span className="text-2xl font-black text-text-primary w-16">{payRate}%</span>
                <div className="flex-1 h-3 bg-surface-overlay rounded-full overflow-hidden shadow-inner">
                  <div className="h-full bg-gradient-to-r from-brand-primary to-brand-accent transition-all duration-slow ease-standard" style={{ width: `${payRate}%` }} />
                </div>
              </div>
            )}
          </div>
        )}

        <Card className="flex flex-col">
          <div className="p-4 border-b border-border-default flex flex-col md:flex-row gap-4 items-center justify-between bg-surface-elevated">
            <div className="flex bg-surface-base p-1 rounded-lg border border-border-subtle w-full md:w-auto overflow-x-auto">
              {[['', 'Todos'], ...(stats && Number(stats.event_price) > 0 ? [['paid', 'Pagados'], ['pending', 'Pendientes'], ['failed', 'Fallidos'], ['manual_approved', 'Aprobados manuales']] : [])].map(([val, lbl]) => (
                <button
                  key={val}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors duration-fast ${
                    filterStatus === val 
                      ? 'bg-surface-overlay text-text-primary shadow-sm' 
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay/50'
                  }`}
                  onClick={() => setFilterStatus(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {addonFilterOptions.length > 0 && (
              <select
                value={filterAddon}
                onChange={(e) => setFilterAddon(e.target.value)}
                className="bg-surface-base border border-border-subtle rounded-lg px-3 py-2 text-sm font-medium text-text-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary min-w-0 w-full md:w-auto"
              >
                <option value="">Todos los adicionales</option>
                {addonFilterOptions.map(opt => (
                  <option key={opt.filterKey} value={opt.filterKey}>{opt.label}</option>
                ))}
              </select>
            )}
            <div className="w-full md:w-64">
              <Input
                type="text"
                placeholder="Buscar por nombre o email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search size={16} />}
              />
            </div>
          </div>

          <div className="p-0 overflow-x-auto min-h-[400px]">
            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={6} columns={hasTicketType ? 8 : 7} />
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center h-64 text-semantic-error">
                <AlertCircle size={32} className="mb-4" />
                <p className="mb-4 font-medium">{loadError}</p>
                <Button variant="secondary" onClick={() => void fetchData()} leftIcon={<RefreshCw size={15} />}>
                  Reintentar
                </Button>
              </div>
            ) : filteredRegistrations.length === 0 ? (
              <div className="p-6">
                <EmptyState 
                  icon={Users} 
                  title="No hay inscripciones" 
                  message={debouncedSearch || filterAddon ? "No encontramos asistentes con los filtros seleccionados." : "Aún no hay inscripciones para este evento. Cuando alguien se registre, aparecerá en esta tabla de forma automática."}
                />
              </div>
            ) : (
              <div
                ref={parentRef}
                className="px-4 pb-4 overflow-auto"
                style={{ height: 'calc(100vh - 300px)', minHeight: 400 }}
              >
                <table className="w-full text-sm text-left text-text-secondary block md:table md:border-separate md:border-spacing-y-2">
                  <thead className="hidden md:table-header-group text-[11px] font-bold text-text-tertiary uppercase tracking-wider sticky top-0 bg-surface-overlay z-10">
                    <tr>
                      <th className="px-6 py-3 bg-surface-elevated">Nombre</th>
                      <th className="px-6 py-3 bg-surface-elevated">Email</th>
                      <th className="px-6 py-3 hidden md:table-cell bg-surface-elevated">Teléfono</th>
                      {hasTicketType && <th className="px-6 py-3 hidden lg:table-cell bg-surface-elevated">Tipo</th>}
                      {stats && Number(stats.event_price) > 0 && <th className="px-6 py-3 bg-surface-elevated">Estado</th>}
                      <th className="px-6 py-3 text-center bg-surface-elevated">Check-in</th>
                      <th className="px-6 py-3 hidden xl:table-cell bg-surface-elevated">Fecha</th>
                      {showActions && <th className="px-6 py-3 text-right bg-surface-elevated">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group">
                    {rowVirtualizer.getVirtualItems().length > 0 && (
                      <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                    )}
                    {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                      const reg = filteredRegistrations[virtualRow.index];
                      const badge = PAY_STATUS[reg.payment_status] || PAY_STATUS.pending;
                      return (
                        <tr
                          key={virtualRow.index}
                          ref={rowVirtualizer.measureElement}
                          data-index={virtualRow.index}
                          className="flex flex-col md:table-row bg-surface-base hover:bg-surface-elevated hover:shadow-premium transition-all duration-base group rounded-xl mb-4 md:mb-0 border border-border-default md:border-none p-4 md:p-0 relative"
                        >
                          <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 font-bold text-text-primary rounded-t-xl md:rounded-l-xl md:rounded-tr-none border-y border-x md:border-x-0 md:border-l border-transparent group-hover:border-border-subtle"><div className="flex justify-between items-center w-full"><span>{reg.full_name}</span><div className="md:hidden">{reg.checked_in ? <Badge variant="success">?</Badge> : <span className="text-text-tertiary text-xs font-medium">-</span>}</div></div></td>
                          <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 font-mono text-xs border-y border-transparent group-hover:border-border-subtle text-text-secondary">{reg.email}</td>
                          <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 border-y border-transparent group-hover:border-border-subtle"><div className="md:hidden text-xs text-text-tertiary uppercase mt-2 mb-1">Teléfono</div>{reg.phone || '-'}</td>
                          {hasTicketType && (
                            <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 border-y border-transparent group-hover:border-border-subtle"><div className="md:hidden text-xs text-text-tertiary uppercase mt-2 mb-1">Tipo de Entrada</div>
                              <span className="bg-surface-overlay px-2 py-1 rounded-md text-xs font-medium text-text-primary">{reg.ticket_type || '-'}</span>
                            </td>
                          )}
                          {stats && Number(stats.event_price) > 0 && (
                            <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 border-y border-transparent group-hover:border-border-subtle"><div className="md:hidden text-xs text-text-tertiary uppercase mt-2 mb-1">Pago</div>
                              <Badge variant={badge.variant}>{badge.label}</Badge>
                            </td>
                          )}
                          <td className="hidden md:table-cell px-6 py-4 text-center border-y border-transparent group-hover:border-border-subtle">
                            {reg.checked_in
                              ? <Badge variant="success">✓</Badge>
                              : <span className="text-text-tertiary text-xs font-medium">-</span>}
                          </td>
                          <td className="block md:table-cell px-0 md:px-6 py-1 md:py-4 font-mono text-xs border-y border-transparent group-hover:border-border-subtle"><div className="md:hidden text-xs text-text-tertiary uppercase mt-2 mb-1">Fecha de creación</div>
                            {new Date(reg.created_at).toLocaleDateString('es-AR')}
                          </td>
                          {showActions && (
                            <td className="block md:table-cell px-0 md:px-6 py-4 text-left md:text-right rounded-b-xl md:rounded-r-xl md:rounded-bl-none border-y border-r border-transparent group-hover:border-border-subtle mt-2 md:mt-0 pt-4 md:pt-3 border-t border-border-default md:border-transparent">
                              <div className="flex justify-start md:justify-end gap-2 md:opacity-0 group-hover:opacity-100 transition-opacity duration-fast">
                                <Button
                                  variant="ghost"
                                  size="compact"
                                  onClick={() => setDetailsTarget(reg)}
                                  title="Ver detalles"
                                >
                                  Detalles
                                </Button>
                                {reg.payment_status !== 'paid' && (
                                  <Button
                                    variant="secondary"
                                    size="compact"
                                    className="text-semantic-success border-semantic-success/30 hover:bg-semantic-success/10 shadow-none"
                                    onClick={() => setConfirmPaymentTarget(reg)}
                                    isLoading={markingId === reg.id}
                                    title={stats && Number(stats.event_price) > 0 ? "Confirmar Pago y Enviar QR" : "Marcar como pagado"}
                                  >
                                    {stats && Number(stats.event_price) > 0 ? "Confirmar Pago | Enviar QR" : "Pagado"}
                                  </Button>
                                )}
                                {reg.payment_status === 'paid' && (
                                  <Button
                                    variant="primary"
                                    size="compact"
                                    className="shadow-none"
                                    onClick={() => handleRequestResendQr(reg)}
                                    isLoading={resendingId === reg.id}
                                    title="Reenviar QR por email"
                                  >
                                    Reenviar QR
                                  </Button>
                                )}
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
          
          {/* Pagination Controls */}
          {paginationInfo.pages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-border-default bg-surface-elevated">
              <div className="text-sm text-text-secondary">
                Mostrando <span className="font-medium text-text-primary">{registrations.length}</span> de <span className="font-medium text-text-primary">{paginationInfo.total}</span> inscripciones
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1 || loading}
                  leftIcon={<ChevronLeft size={16} />}
                >
                  Anterior
                </Button>
                <div className="flex items-center justify-center min-w-10 px-2 text-sm font-medium text-text-primary bg-surface-base border border-border-subtle rounded-lg">
                  {page} / {paginationInfo.pages}
                </div>
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => setPage(p => Math.min(paginationInfo.pages, p + 1))}
                  disabled={page === paginationInfo.pages || loading}
                  rightIcon={<ChevronRight size={16} />}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </Card>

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
        />
      </main>
    </div>
  );
}




