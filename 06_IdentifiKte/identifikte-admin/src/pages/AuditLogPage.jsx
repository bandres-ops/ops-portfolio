import { useEffect, useMemo, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, Filter } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Loader } from '../components/ui/Loader';
import { EmptyState } from '../components/ui/EmptyState';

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
};

const ENTITY_LABELS = {
  auth: 'Autenticación',
  event: 'Evento',
  staff: 'Staff',
  registration: 'Inscripción',
};

const ACTION_OPTIONS = ['', ...Object.keys(ACTION_LABELS)];
const ENTITY_OPTIONS = ['', ...Object.keys(ENTITY_LABELS)];

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const toDateStart = (value) => (value ? `${value}T00:00:00.000Z` : '');
const toDateEnd = (value) => (value ? `${value}T23:59:59.999Z` : '');

const getBadgeVariant = (action) => {
  if (['login', 'create_event', 'create_staff'].includes(action)) return 'success';
  if (['logout', 'archive_event', 'deactivate_staff'].includes(action)) return 'warning';
  if (['mark_paid', 'checkin_qr'].includes(action)) return 'primary';
  return 'default';
};

const detailsSummary = (details) => {
  if (!details || typeof details !== 'object') return '—';
  const entries = Object.entries(details).filter(([key]) => key !== 'duration_ms' && key !== 'status_code');
  if (entries.length === 0) return '—';
  return entries
    .slice(0, 2)
    .map(([key, value]) => {
      if (Array.isArray(value)) return `${key}: [${value.join(', ')}]`;
      if (value && typeof value === 'object') return `${key}: {...}`;
      return `${key}: ${String(value)}`;
    })
    .join(' · ');
};

export default function AuditLogPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
  const [filters, setFilters] = useState({
    search: '',
    action: '',
    entity: '',
    eventId: '',
    fromDate: '',
    toDate: '',
  });

  const queryParams = useMemo(() => ({
    page,
    limit: 50,
    search: filters.search || undefined,
    action: filters.action || undefined,
    entity: filters.entity || undefined,
    eventId: filters.eventId || undefined,
    from: toDateStart(filters.fromDate) || undefined,
    to: toDateEnd(filters.toDate) || undefined,
  }), [page, filters]);

  useEffect(() => {
    let cancelled = false;

    const fetchLogs = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await api.get('/api/superadmin/audit-logs', { params: queryParams });
        if (cancelled) return;
        const allLogs = response.data.data.logs || []; setLogs(allLogs.filter(log => log.role !== "staff"));
        setPagination(response.data.data.pagination || { page: 1, limit: 50, total: 0, pages: 0 });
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

    return () => {
      cancelled = true;
    };
  }, [queryParams, refreshKey, toast]);

  const handleFilterChange = (key) => (event) => {
    const value = event.target.value;
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters({
      search: '',
      action: '',
      entity: '',
      eventId: '',
      fromDate: '',
      toDate: '',
    });
  };

  return (
    <div className="flex h-screen bg-surface-overlay overflow-hidden">
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Auditoría Global</h1>
            <p className="text-text-secondary mt-1 font-medium">Trazabilidad de acciones de superadministradores.</p>
          </div>
          <Button variant="secondary" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        </div>

        {/* Hero Banner */}
        <div className="bg-surface-elevated/30 border border-border-subtle rounded-xl p-6 mb-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-primary">Registro de Actividad (Superadmin)</h2>
              <p className="text-sm text-text-secondary font-medium mt-1">
                Visualización de todo el historial operativo de la plataforma
              </p>
            </div>
          </div>
          <div className="flex gap-4">
            <div className="text-right">
              <span className="block text-2xl font-black text-text-primary">{pagination.total.toLocaleString('es-AR')}</span>
              <span className="block text-[11px] font-bold text-text-secondary mt-0.5 uppercase tracking-wider">Eventos auditados</span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
            <Filter size={18} className="text-text-tertiary" />
            Filtros
          </h2>
          {(filters.search || filters.action || filters.entity || filters.eventId || filters.fromDate || filters.toDate) && (
            <Button variant="ghost" size="compact" onClick={resetFilters}>
              Limpiar filtros
            </Button>
          )}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
          <div className="xl:col-span-2">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-tertiary">
                <Search size={16} />
              </div>
              <input
                type="text"
                className="w-full h-11 pl-10 pr-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all placeholder:text-text-tertiary text-text-primary"
                placeholder="Buscar por usuario o acción..."
                value={filters.search}
                onChange={handleFilterChange('search')}
              />
            </div>
          </div>
          
          <select
            className="w-full h-11 px-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all text-text-primary"
            value={filters.action}
            onChange={handleFilterChange('action')}
          >
            <option value="">Acción: Todas</option>
            {ACTION_OPTIONS.filter(Boolean).map((action) => (
              <option key={action} value={action}>{ACTION_LABELS[action]}</option>
            ))}
          </select>
          
          <select
            className="w-full h-11 px-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all text-text-primary"
            value={filters.entity}
            onChange={handleFilterChange('entity')}
          >
            <option value="">Entidad: Todas</option>
            {ENTITY_OPTIONS.filter(Boolean).map((entity) => (
              <option key={entity} value={entity}>{ENTITY_LABELS[entity]}</option>
            ))}
          </select>

          <input
            type="date"
            className="w-full h-11 px-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all text-text-primary"
            value={filters.fromDate}
            onChange={handleFilterChange('fromDate')}
            title="Desde"
          />

          <input
            type="date"
            className="w-full h-11 px-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all text-text-primary"
            value={filters.toDate}
            onChange={handleFilterChange('toDate')}
            title="Hasta"
          />
        </div>

        <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

        {/* Table */}
        <div className="flex flex-col">
          <div className="overflow-x-auto min-h-[400px] bg-surface-base border border-border-subtle rounded-xl">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
                <Loader className="w-8 h-8 mb-4" />
                <p className="text-sm font-medium">Cargando auditoría...</p>
              </div>
            ) : logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[400px] text-text-secondary text-center px-4 border-2 border-dashed border-border-subtle m-4 rounded-xl">
                <div className="w-12 h-12 rounded-full bg-surface-elevated flex items-center justify-center mb-4">
                  <Search className="w-6 h-6 text-text-tertiary" />
                </div>
                <h3 className="text-lg font-bold text-text-primary mb-1">Sin registros</h3>
                <p className="text-sm">No hay actividad de auditoría para los filtros seleccionados.</p>
              </div>
            ) : (
              <table className="w-full text-left text-sm min-w-[1280px]">
                <thead className="bg-surface-elevated/50 text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky top-0 z-10">
                  <tr>
                    <th className="px-5 py-4 whitespace-nowrap">Fecha</th>
                    <th className="px-5 py-4 whitespace-nowrap">Usuario</th>
                    <th className="px-5 py-4 whitespace-nowrap">Rol</th>
                    <th className="px-5 py-4 whitespace-nowrap">Acción</th>
                    <th className="px-5 py-4 whitespace-nowrap">Entidad</th>
                    <th className="px-5 py-4 whitespace-nowrap">Entity ID</th>
                    <th className="px-5 py-4 whitespace-nowrap">Evento</th>
                    <th className="px-5 py-4 whitespace-nowrap">IP</th>
                    <th className="px-5 py-4 whitespace-nowrap">Detalles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-elevated transition-colors group">
                      <td className="px-5 py-4 text-[13px] text-text-tertiary font-mono">{formatDateTime(log.timestamp)}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-text-primary">{log.user_name || 'Usuario eliminado'}</span>
                          <span className="text-[11px] text-text-tertiary break-words font-mono">{log.user_email || log.user_id}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold bg-surface-elevated text-text-secondary border border-border-default uppercase">
                          {log.role || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={getBadgeVariant(log.action)}>
                          {ACTION_LABELS[log.action] || log.action}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-[13px] font-medium text-text-secondary">{ENTITY_LABELS[log.entity] || log.entity}</td>
                      <td className="px-5 py-4 text-[11px] font-mono text-text-tertiary break-words">{log.entity_id || '—'}</td>
                      <td className="px-5 py-4 text-[13px] font-semibold text-text-secondary">{log.event_name || '—'}</td>
                      <td className="px-5 py-4 text-[11px] font-mono text-text-tertiary">{log.ip || '—'}</td>
                      <td className="px-5 py-4 text-[12px] text-text-tertiary max-w-[200px] truncate" title={detailsSummary(log.details)}>{detailsSummary(log.details)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        
        {/* Pagination */}
        {!loading && logs.length > 0 && pagination.pages > 1 && (
          <div className="mt-6 flex items-center justify-between text-sm text-text-secondary">
            <span>
              Mostrando {logs.length} de {pagination.total.toLocaleString('es-AR')} registros
            </span>
            <div className="flex items-center gap-4">
              <Button
                variant="secondary"
                size="compact"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={loading || page <= 1}
              >
                Anterior
              </Button>
              <span className="font-medium text-text-primary">{page} / {pagination.pages}</span>
              <Button
                variant="secondary"
                size="compact"
                onClick={() => setPage((p) => p + 1)}
                disabled={loading || page >= pagination.pages}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
