import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, History, SlidersHorizontal, ChevronRight } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterDrawer, FilterChip } from '../components/ui/FilterDrawer';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';

const ACTION_LABELS = {
  login: 'Login',
  logout: 'Logout',
  create_event: 'Crear evento',
  edit_event: 'Editar evento',
  archive_event: 'Archivar evento',
  create_staff: 'Crear staff',
  edit_staff: 'Editar staff',
  deactivate_staff: 'Desactivar staff',
  mark_paid: 'Marcar pago',
  checkin_qr: 'Check-in QR',
  reveal_medical_info: 'Ver info médica',
  reset_staff_password: 'Reset contraseña',
};

const ENTITY_LABELS = {
  auth: 'Autenticación',
  event: 'Evento',
  staff: 'Staff',
  registration: 'Inscripción',
};

const ACTION_OPTIONS = [
  { value: '', label: 'Todas las acciones' },
  { value: 'checkin_qr', label: 'Check-in QR' },
  { value: 'mark_paid', label: 'Marcar pago' },
  { value: 'create_staff', label: 'Crear staff' },
  { value: 'edit_staff', label: 'Editar staff' },
  { value: 'deactivate_staff', label: 'Desactivar staff' },
  { value: 'reset_staff_password', label: 'Reset contraseña' },
  { value: 'reveal_medical_info', label: 'Ver info médica' },
];

const ROLE_OPTIONS = [
  { value: '', label: 'Todos los roles' },
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'staff', label: 'Staff' },
];

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const getBadgeVariant = (action) => {
  if (['login', 'create_event', 'create_staff', 'mark_paid'].includes(action)) return 'success';
  if (['logout', 'archive_event', 'deactivate_staff'].includes(action)) return 'warning';
  if (['checkin_qr'].includes(action)) return 'metric';
  return 'default';
};

const detailsSummary = (details) => {
  if (!details || typeof details !== 'object') return '—';
  
  const summaries = [];
  
  if (details.next_payment_status) summaries.push(`Nuevo estado: ${details.next_payment_status === 'paid' ? 'Aprobado' : details.next_payment_status}`);
  if (details.amount) summaries.push(`Monto: $${details.amount}`);
  if (details.method) summaries.push(`Método: ${details.method}`);
  if (details.status) summaries.push(`Estado: ${details.status}`);
  if (details.checkin_method) summaries.push(`Vía: ${details.checkin_method}`);
  
  if (summaries.length > 0) return summaries.join(' · ');
  
  // Generic fallback if we don't know the exact keys
  const values = Object.values(details)
    .filter(val => typeof val === 'string' || typeof val === 'number')
    .filter(val => String(val).length < 25);
    
  if (values.length > 0) return values.slice(0, 2).join(' · ');
  
  return 'Ver registro completo';
};

export default function EventAuditLogsPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  
  const [filters, setFilters] = useState({
    search: '',
    action: '',
    role: '',
    fromDate: '',
    toDate: '',
  });

  const toDateStart = (d) => d ? `${d}T00:00:00.000Z` : undefined;
  const toDateEnd   = (d) => d ? `${d}T23:59:59.999Z` : undefined;

  const queryParams = useMemo(() => ({
    page,
    limit: 50,
    search: filters.search || undefined,
    action: filters.action || undefined,
    role: filters.role || undefined,
    from: toDateStart(filters.fromDate) || undefined,
    to: toDateEnd(filters.toDate) || undefined,
  }), [page, filters]);

  const resetFilters = () => {
    setFilters({ search: '', action: '', role: '', fromDate: '', toDate: '' });
    setPage(1);
  };

  const hasActiveFilters = Object.values(filters).some(Boolean);

  useEffect(() => {
    let cancelled = false;
    const fetchLogs = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await api.get(`/api/events/${eventId}/audit-logs`, { params: queryParams });
        if (cancelled) return;
        setLogs(response.data.data || []);
        setPagination(response.data.pagination || { page: 1, limit: 50, total: 0, totalPages: 0 });
      } catch (err) {
        if (cancelled) return;
        const message = err.response?.data?.error?.message || 'No se pudo cargar la auditoría.';
        setError(message);
        toast.error(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchLogs();
    return () => { cancelled = true; };
  }, [eventId, queryParams, refreshKey, toast]);

  return (
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">

        {/* Header */}
        <PageHeader
          title="Auditoría del Evento"
          subtitle="Historial de acciones de tu equipo en este evento. Cada escaneo, pago, y modificación queda registrado con usuario, rol e IP."
          actions={
            <Button 
              variant="outline" 
              className="border-border-default bg-surface-base hover:bg-surface-hover text-text-primary transition-all shadow-sm rounded-lg"
              onClick={() => setRefreshKey((v) => v + 1)} 
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : 'text-text-secondary'} />
              <span className="font-semibold text-[13px]">Actualizar</span>
            </Button>
          }
        />

        {error && <PageErrorBanner message={error} className="mb-8" />}

        {/* Toolbar & Filters */}
        <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden mb-8">
          <div className="p-4 border-b border-border-subtle flex flex-col md:flex-row md:items-center gap-4 justify-between bg-surface-elevated">
            <div className="w-full md:w-80">
              <Input
                type="text"
                placeholder="Buscar por usuario o acción..."
                value={filters.search}
                onChange={(e) => { setFilters(f => ({ ...f, search: e.target.value })); setPage(1); }}
                leftIcon={<Search size={16} />}
              />
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <Button 
                variant="outline" 
                className="shrink-0 w-full md:w-auto"
                leftIcon={<SlidersHorizontal size={16} />}
                onClick={() => setIsFilterDrawerOpen(true)}
              >
                Filtros avanzados {(filters.action || filters.role || filters.fromDate || filters.toDate) ? ' (Activos)' : ''}
              </Button>
            </div>
          </div>

          {/* Active Filters Bar */}
          {hasActiveFilters && (
            <div className="px-5 py-3 border-b border-border-subtle bg-surface-base flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-text-tertiary uppercase tracking-wider mr-2">Filtros:</span>
              {filters.search && <FilterChip label="Búsqueda" value={filters.search} onRemove={() => setFilters(f => ({...f, search: ''}))} />}
              {filters.action && <FilterChip label="Acción" value={ACTION_LABELS[filters.action] || filters.action} onRemove={() => setFilters(f => ({...f, action: ''}))} />}
              {filters.role && <FilterChip label="Rol" value={filters.role} onRemove={() => setFilters(f => ({...f, role: ''}))} />}
              {filters.fromDate && <FilterChip label="Desde" value={filters.fromDate} onRemove={() => setFilters(f => ({...f, fromDate: ''}))} />}
              {filters.toDate && <FilterChip label="Hasta" value={filters.toDate} onRemove={() => setFilters(f => ({...f, toDate: ''}))} />}
              <button className="text-xs text-brand-green hover:text-brand-green/80 font-medium ml-2" onClick={resetFilters}>
                Limpiar todos
              </button>
            </div>
          )}

          {/* Table */}
          <div className="bg-surface-base min-h-[400px]">
            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={8} columns={5} />
              </div>
            ) : !loading && logs.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="Sin resultados"
                message={hasActiveFilters ? 'No hay logs que coincidan con los filtros.' : 'Aún no hay acciones registradas para este evento.'}
                compact={false}
              />
            ) : (
              <div className="overflow-x-auto w-full custom-scrollbar" style={{ maxHeight: 'calc(100vh - 350px)' }}>
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="sticky top-0 bg-surface-overlay shadow-sm z-10">
                    <tr>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap">Fecha</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap">Usuario</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap">Acción</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap hidden md:table-cell">Entidad</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap hidden lg:table-cell">Detalles Rápidos</th>
                      <th className="px-5 py-3 border-b border-border-default"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {logs.map((log) => (
                      <tr 
                        key={log.id} 
                        className="group hover:bg-surface-hover transition-colors duration-150 cursor-pointer"
                        onClick={() => setSelectedLog(log)}
                      >
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="font-mono text-xs text-text-secondary">{formatDateTime(log.timestamp)}</div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-semibold text-text-primary mb-0.5">{log.user_name || 'Usuario eliminado'}</div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-text-secondary">{log.user_email || log.user_id}</span>
                            {log.role && (
                              <span className="text-[10px] uppercase font-bold text-text-tertiary bg-surface-input px-1.5 py-0.5 rounded">{log.role}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <Badge variant={getBadgeVariant(log.action)}>
                            {ACTION_LABELS[log.action] || log.action}
                          </Badge>
                        </td>
                        <td className="px-5 py-4 font-medium text-text-secondary hidden md:table-cell">
                          {ENTITY_LABELS[log.entity] || log.entity}
                        </td>
                        <td className="px-5 py-4 text-xs text-text-tertiary hidden lg:table-cell max-w-[200px] truncate">
                          {detailsSummary(log.details)}
                        </td>
                        <td className="px-5 py-4 text-right text-text-tertiary group-hover:text-text-primary transition-colors">
                          <ChevronRight size={18} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination */}
          {!loading && logs.length > 0 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-border-default bg-surface-elevated">
              <span className="text-xs text-text-secondary">
                Mostrando <span className="font-semibold text-text-primary">{logs.length}</span> de <span className="font-semibold text-text-primary">{pagination.total?.toLocaleString('es-AR')}</span> registros
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="compact" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                  Anterior
                </Button>
                <span className="text-sm font-medium text-text-primary px-2">
                  {pagination.page} / {Math.max(pagination.totalPages, 1)}
                </span>
                <Button variant="outline" size="compact" onClick={() => setPage((p) => Math.min(pagination.totalPages || 1, p + 1))} disabled={page >= pagination.totalPages}>
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* ── Modals & Drawers ── */}

        <FilterDrawer
          isOpen={isFilterDrawerOpen}
          onClose={() => setIsFilterDrawerOpen(false)}
          onClear={resetFilters}
          title="Filtros de Auditoría"
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Acción</label>
              <select
                value={filters.action}
                onChange={(e) => { setFilters((f) => ({ ...f, action: e.target.value })); setPage(1); }}
                className="w-full bg-surface-input border border-border-input rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                {ACTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Rol de usuario</label>
              <select
                value={filters.role}
                onChange={(e) => { setFilters((f) => ({ ...f, role: e.target.value })); setPage(1); }}
                className="w-full bg-surface-input border border-border-input rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Desde</label>
              <Input type="date" value={filters.fromDate} onChange={(e) => { setFilters((f) => ({ ...f, fromDate: e.target.value })); setPage(1); }} />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Hasta</label>
              <Input type="date" value={filters.toDate} onChange={(e) => { setFilters((f) => ({ ...f, toDate: e.target.value })); setPage(1); }} />
            </div>
          </div>
        </FilterDrawer>

        <Dialog
          isOpen={!!selectedLog}
          onClose={() => setSelectedLog(null)}
          title="Detalle del Log"
          size="drawer"
        >
          {selectedLog && (
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-bold text-text-tertiary uppercase tracking-wider mb-2">Información General</h4>
                <div className="bg-surface-elevated rounded-xl p-4 border border-border-subtle space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Fecha</span>
                    <span className="text-sm font-mono text-text-primary">{formatDateTime(selectedLog.timestamp)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Acción</span>
                    <Badge variant={getBadgeVariant(selectedLog.action)}>{ACTION_LABELS[selectedLog.action] || selectedLog.action}</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Entidad</span>
                    <span className="text-sm font-medium text-text-primary">{ENTITY_LABELS[selectedLog.entity] || selectedLog.entity}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Entity ID</span>
                    <span className="text-xs font-mono text-text-primary truncate ml-4">{selectedLog.entity_id || '—'}</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-text-tertiary uppercase tracking-wider mb-2">Usuario e IP</h4>
                <div className="bg-surface-elevated rounded-xl p-4 border border-border-subtle space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Nombre</span>
                    <span className="text-sm font-medium text-text-primary">{selectedLog.user_name || '—'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Email/ID</span>
                    <span className="text-sm font-medium text-text-primary">{selectedLog.user_email || selectedLog.user_id}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">Rol</span>
                    <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary">{selectedLog.role || '—'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-text-secondary">IP</span>
                    <span className="text-sm font-mono text-text-primary">{selectedLog.ip_address || '—'}</span>
                  </div>
                </div>
              </div>

              {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-text-tertiary uppercase tracking-wider mb-2">Detalles (JSON)</h4>
                  <div className="bg-surface-input rounded-xl p-4 border border-border-default overflow-x-auto">
                    <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap break-all">
                      {JSON.stringify(selectedLog.details, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </Dialog>

      </main>
    </div>
  );
}
