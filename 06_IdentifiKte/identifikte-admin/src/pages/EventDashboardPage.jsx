import { useCallback, useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle, Clock, Download, RefreshCw, Search, Users, ExternalLink, Upload, FileText, FileSpreadsheet } from 'lucide-react';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { hasPermission } from '../utils/access';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { Loader } from '../components/ui/Loader';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { useDebounce } from '../hooks/useDebounce';

const RegistrationDetailsModal = ({ registration, isOpen, onClose }) => {
  if (!registration) return null;

  const renderValue = (val) => {
    if (typeof val === 'string' && (val.startsWith('http://') || val.startsWith('https://'))) {
      return (
        <a href={val} target="_blank" rel="noopener noreferrer" className="text-brand-primary hover:underline flex items-center gap-1">
          Ver archivo <ExternalLink size={14} />
        </a>
      );
    }
    if (typeof val === 'object' && val !== null) {
      if (val.url) {
         return (
           <a href={val.url} target="_blank" rel="noopener noreferrer" className="text-brand-primary hover:underline flex items-center gap-1">
             Ver archivo <ExternalLink size={14} />
           </a>
         );
      }
      return <pre className="whitespace-pre-wrap text-xs bg-surface-overlay p-2 rounded-md font-mono mt-1 text-text-secondary">{JSON.stringify(val, null, 2)}</pre>;
    }
    return String(val);
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Detalles de la Inscripción">
      <div className="space-y-4 text-sm text-text-primary mt-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="block text-text-tertiary text-xs font-medium uppercase tracking-wider mb-1">Nombre</span>
            <span className="font-medium">{registration.full_name}</span>
          </div>
          <div>
            <span className="block text-text-tertiary text-xs font-medium uppercase tracking-wider mb-1">Email</span>
            <span className="font-medium">{registration.email}</span>
          </div>
          <div>
            <span className="block text-text-tertiary text-xs font-medium uppercase tracking-wider mb-1">Teléfono</span>
            <span>{registration.phone || 'N/A'}</span>
          </div>
          <div>
            <span className="block text-text-tertiary text-xs font-medium uppercase tracking-wider mb-1">Tipo de Entrada</span>
            <span>{registration.ticket_type}</span>
          </div>
          <div>
            <span className="block text-text-tertiary text-xs font-medium uppercase tracking-wider mb-1">Precio</span>
            <span>{registration.ticket_price != null ? `$${registration.ticket_price}` : 'Gratis'}</span>
          </div>
        </div>

        {registration.additional_data && Object.keys(registration.additional_data).length > 0 && (
          <div className="pt-4 border-t border-border-subtle">
            <h3 className="text-sm font-semibold mb-3">Datos Adicionales</h3>
            <ul className="space-y-3">
              {Object.entries(registration.additional_data).map(([key, value]) => (
                <li key={key} className="bg-surface-overlay/50 p-3 rounded-lg border border-border-default">
                  <strong className="block text-text-secondary text-xs uppercase mb-1">{key}</strong> 
                  <span className="text-text-primary">{renderValue(value)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="pt-6 flex justify-end">
          <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Dialog>
  );
};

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
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [resendTarget, setResendTarget] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [detailsTarget, setDetailsTarget] = useState(null);
  const [exportingKey, setExportingKey] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const canUpdateRegistrations = hasPermission(user?.permissions, 'registrations.update');
  const canReadRegistrations = hasPermission(user?.permissions, 'registrations.read');
  const showActions = canUpdateRegistrations;

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const [regRes, statsRes] = await Promise.allSettled([
        api.get(`/api/events/${eventId}/registrations`, {
          params: { search: debouncedSearch, status: filterStatus || undefined },
        }),
        api.get(`/api/events/${eventId}/stats`),
      ]);

      if (regRes.status === 'fulfilled') {
        setRegistrations(regRes.value.data.data.registrations);
      } else {
        const message = getErrorMessage(regRes.reason, 'No pudimos cargar las inscripciones.');
        setRegistrations([]);
        setLoadError(message);
        toast.error(message);
      }

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data.data);
      } else {
        toast.error(getErrorMessage(statsRes.reason, 'No pudimos cargar las estadisticas del evento.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [eventId, debouncedSearch, filterStatus, toast]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleMarkPaid = async (regId) => {
    setMarkingId(regId);
    try {
      await api.post(`/api/events/${eventId}/registrations/${regId}/mark-paid`);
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
      await api.post(`/api/events/${eventId}/registrations/${resendTarget.id}/resend-qr`);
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
      const { data } = await api.post(`/api/events/${eventId}/imports/registrations`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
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
    <div className="flex min-h-screen bg-surface-overlay page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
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
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <Card elevated hover className="relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 p-4 opacity-5 transition-transform duration-slow group-hover:scale-110 group-hover:-rotate-6 text-brand-primary">
                <Users size={80} />
              </div>
              <CardContent className="p-5 flex flex-col relative z-10">
                <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center shrink-0 mb-3 shadow-sm">
                  <Users size={20} className="text-brand-primary" strokeWidth={2.5} />
                </div>
                <span className="text-3xl font-black text-text-primary tracking-tight">{stats.total}</span>
                <span className="text-xs text-text-secondary uppercase tracking-wider font-semibold mt-1">Total</span>
              </CardContent>
            </Card>
            
            <Card elevated hover className="relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 p-4 opacity-5 transition-transform duration-slow group-hover:scale-110 group-hover:-rotate-6 text-semantic-success">
                <CheckCircle size={80} />
              </div>
              <CardContent className="p-5 flex flex-col relative z-10">
                <div className="w-10 h-10 rounded-xl bg-semantic-success/10 flex items-center justify-center shrink-0 mb-3 shadow-sm">
                  <CheckCircle size={20} className="text-semantic-success" strokeWidth={2.5} />
                </div>
                <span className="text-3xl font-black text-text-primary tracking-tight">{stats.paid}</span>
                <span className="text-xs text-text-secondary uppercase tracking-wider font-semibold mt-1">Pagados</span>
              </CardContent>
            </Card>
            
            <Card elevated hover className="relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 p-4 opacity-5 transition-transform duration-slow group-hover:scale-110 group-hover:-rotate-6 text-semantic-warning">
                <Clock size={80} />
              </div>
              <CardContent className="p-5 flex flex-col relative z-10">
                <div className="w-10 h-10 rounded-xl bg-semantic-warning/10 flex items-center justify-center shrink-0 mb-3 shadow-sm">
                  <Clock size={20} className="text-semantic-warning" strokeWidth={2.5} />
                </div>
                <span className="text-3xl font-black text-text-primary tracking-tight">{stats.pending}</span>
                <span className="text-xs text-text-secondary uppercase tracking-wider font-semibold mt-1">Pendientes</span>
              </CardContent>
            </Card>
            
            <Card elevated hover className="relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 p-4 opacity-5 transition-transform duration-slow group-hover:scale-110 group-hover:-rotate-6 text-semantic-error">
                <AlertCircle size={80} />
              </div>
              <CardContent className="p-5 flex flex-col relative z-10">
                <div className="w-10 h-10 rounded-xl bg-semantic-error/10 flex items-center justify-center shrink-0 mb-3 shadow-sm">
                  <AlertCircle size={20} className="text-semantic-error" strokeWidth={2.5} />
                </div>
                <span className="text-3xl font-black text-text-primary tracking-tight">{stats.failed}</span>
                <span className="text-xs text-text-secondary uppercase tracking-wider font-semibold mt-1">Fallidos</span>
              </CardContent>
            </Card>
            
            <Card elevated hover className="relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 p-4 opacity-5 transition-transform duration-slow group-hover:scale-110 group-hover:-rotate-6 text-semantic-info">
                <CheckCircle size={80} />
              </div>
              <CardContent className="p-5 flex flex-col relative z-10">
                <div className="w-10 h-10 rounded-xl bg-semantic-info/10 flex items-center justify-center shrink-0 mb-3 shadow-sm">
                  <CheckCircle size={20} className="text-semantic-info" strokeWidth={2.5} />
                </div>
                <span className="text-3xl font-black text-text-primary tracking-tight">{stats.checked_in}</span>
                <span className="text-xs text-text-secondary uppercase tracking-wider font-semibold mt-1">Presentes</span>
              </CardContent>
            </Card>
            
            <div className="col-span-2 lg:col-span-5 bg-surface-elevated shadow-sm border border-border-subtle rounded-2xl p-5 flex items-center gap-6">
              <span className="text-sm font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap">Tasa de pago</span>
              <span className="text-2xl font-black text-text-primary w-16">{payRate}%</span>
              <div className="flex-1 h-3 bg-surface-overlay rounded-full overflow-hidden shadow-inner">
                <div className="h-full bg-gradient-to-r from-brand-primary to-brand-accent transition-all duration-slow ease-standard" style={{ width: `${payRate}%` }} />
              </div>
            </div>
          </div>
        )}

        <Card className="flex flex-col">
          <div className="p-4 border-b border-border-default flex flex-col md:flex-row gap-4 items-center justify-between bg-surface-elevated">
            <div className="flex bg-surface-base p-1 rounded-lg border border-border-subtle w-full md:w-auto overflow-x-auto">
              {[['', 'Todos'], ['paid', 'Pagados'], ['pending', 'Pendientes'], ['failed', 'Fallidos']].map(([val, lbl]) => (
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
              <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
                <Loader className="w-8 h-8 mb-4" />
                <p>Cargando inscripciones...</p>
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center h-64 text-semantic-error">
                <AlertCircle size={32} className="mb-4" />
                <p className="mb-4 font-medium">{loadError}</p>
                <Button variant="secondary" onClick={() => void fetchData()} leftIcon={<RefreshCw size={15} />}>
                  Reintentar
                </Button>
              </div>
            ) : (
              <div className="px-4 pb-4">
                <table className="w-full text-sm text-left text-text-secondary border-separate border-spacing-y-2">
                  <thead className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">
                    <tr>
                      <th className="px-6 py-3">Nombre</th>
                      <th className="px-6 py-3">Email</th>
                      <th className="px-6 py-3 hidden md:table-cell">Teléfono</th>
                      <th className="px-6 py-3 hidden lg:table-cell">Tipo</th>
                      <th className="px-6 py-3">Estado</th>
                      <th className="px-6 py-3 text-center">Check-in</th>
                      <th className="px-6 py-3 hidden xl:table-cell">Fecha</th>
                      {showActions && <th className="px-6 py-3 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.length === 0 ? (
                      <tr>
                        <td colSpan={showActions ? 8 : 7} className="px-6 py-12 text-center text-text-tertiary bg-surface-base rounded-xl">
                          Sin resultados
                        </td>
                      </tr>
                    ) : registrations.map((reg) => {
                      const badge = PAY_STATUS[reg.payment_status] || PAY_STATUS.pending;
                      return (
                        <tr key={reg.id} className="bg-surface-base hover:bg-surface-elevated hover:shadow-premium transition-all duration-base group rounded-xl">
                          <td className="px-6 py-4 font-bold text-text-primary rounded-l-xl border-y border-l border-transparent group-hover:border-border-subtle">{reg.full_name}</td>
                          <td className="px-6 py-4 font-mono text-xs border-y border-transparent group-hover:border-border-subtle">{reg.email}</td>
                          <td className="px-6 py-4 hidden md:table-cell border-y border-transparent group-hover:border-border-subtle">{reg.phone || '—'}</td>
                          <td className="px-6 py-4 hidden lg:table-cell border-y border-transparent group-hover:border-border-subtle">
                            <span className="bg-surface-overlay px-2 py-1 rounded-md text-xs font-medium text-text-primary">{reg.ticket_type || '—'}</span>
                          </td>
                          <td className="px-6 py-4 border-y border-transparent group-hover:border-border-subtle">
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                          </td>
                          <td className="px-6 py-4 text-center border-y border-transparent group-hover:border-border-subtle">
                            {reg.checked_in
                              ? <Badge variant="success">✓</Badge>
                              : <span className="text-text-tertiary text-xs font-medium">—</span>}
                          </td>
                          <td className="px-6 py-4 font-mono text-xs hidden xl:table-cell border-y border-transparent group-hover:border-border-subtle">
                            {new Date(reg.created_at).toLocaleDateString('es-AR')}
                          </td>
                          {showActions && (
                            <td className="px-6 py-3 text-right rounded-r-xl border-y border-r border-transparent group-hover:border-border-subtle">
                              <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-fast">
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
                                    onClick={() => handleMarkPaid(reg.id)}
                                    isLoading={markingId === reg.id}
                                    title="Marcar como pagado"
                                  >
                                    Pagado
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
                  </tbody>
                </table>
              </div>
            )}
          </div>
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
        
        <RegistrationDetailsModal
          registration={detailsTarget}
          isOpen={!!detailsTarget}
          onClose={() => setDetailsTarget(null)}
        />
      </main>
    </div>
  );
}
