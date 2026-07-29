import { useEffect, useMemo, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, Filter } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card } from '../components/ui/Card';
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
  if (!value) return 'â€”';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'â€”';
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
  if (!details || typeof details !== 'object') return 'â€”';
  const entries = Object.entries(details).filter(([key]) => key !== 'duration_ms' && key !== 'status_code');
  if (entries.length === 0) return 'â€”';
  return entries
    .slice(0, 2)
    .map(([key, value]) => {
      if (Array.isArray(value)) return `${key}: [${value.join(', ')}]`;
      if (value && typeof value === 'object') return `${key}: {...}`;
      return `${key}: ${String(value)}`;
    })
    .join(' Â· ');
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
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Auditoría</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Consulta centralizada de acciones administrativas y operativas.</p>
          </div>
          <Button variant="secondary" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        </div>

        {/* Hero Card */}
        <div className="bg-surface-base border border-border-default rounded-[24px] p-6 lg:p-8 mb-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 shadow-sm">
          <div className="flex items-start gap-5">
            <div className="w-14 h-14 rounded-2xl bg-brand-primary text-text-inverse flex items-center justify-center shrink-0 shadow-md">
              <ShieldAlert size={26} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary mb-1.5">Registro de actividad</h2>
              <p className="text-text-secondary max-w-2xl font-medium leading-relaxed">
                Usuario, rol, acción, entidad, IP y agente quedan trazados para cada operación clave.
              </p>
            </div>
          </div>
          <div className="flex gap-4 w-full lg:w-auto">
            <div className="flex-1 lg:min-w-[140px] p-4 bg-surface-elevated border border-border-subtle rounded-xl shadow-sm">
              <span className="block text-3xl font-black text-text-primary tracking-tight">{pagination.total.toLocaleString('es-AR')}</span>
              <span className="block text-[11px] font-bold text-text-secondary mt-1 uppercase tracking-widest">Eventos auditados</span>
            </div>
            <div className="flex-1 lg:min-w-[140px] p-4 bg-surface-elevated border border-border-subtle rounded-xl shadow-sm">
              <span className="block text-3xl font-black text-text-primary tracking-tight">{pagination.pages}</span>
              <span className="block text-[11px] font-bold text-text-secondary mt-1 uppercase tracking-widest">Páginas</span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <Card className="mb-6 bg-surface-elevated">
          <div className="flex items-center justify-between p-4 border-b border-border-default">
            <div className="flex items-center gap-2 text-text-primary">
              <Filter size={18} />
              <h2 className="font-semibold">Filtros</h2>
            </div>
            <Button variant="ghost" size="compact" onClick={resetFilters}>
              Limpiar
            </Button>
          </div>
          
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Buscar</label>
              <Input
                type="text"
                placeholder="Usuario, acción, IP o agente"
                value={filters.search}
                onChange={handleFilterChange('search')}
                leftIcon={<Search size={16} />}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Acción</label>
              <select
                className="w-full h-10 px-3 py-2 text-sm bg-surface-base border border-border-default rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
                value={filters.action}
                onChange={handleFilterChange('action')}
              >
                <option value="">Todas</option>
                {ACTION_OPTIONS.filter(Boolean).map((action) => (
                  <option key={action} value={action}>{ACTION_LABELS[action]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Entidad</label>
              <select
                className="w-full h-10 px-3 py-2 text-sm bg-surface-base border border-border-default rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
                value={filters.entity}
                onChange={handleFilterChange('entity')}
              >
                <option value="">Todas</option>
                {ENTITY_OPTIONS.filter(Boolean).map((entity) => (
                  <option key={entity} value={entity}>{ENTITY_LABELS[entity]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Evento ID</label>
              <Input
                type="text"
                placeholder="UUID de evento"
                value={filters.eventId}
                onChange={handleFilterChange('eventId')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Desde</label>
              <Input
                type="date"
                value={filters.fromDate}
                onChange={handleFilterChange('fromDate')}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-text-primary">Hasta</label>
              <Input
                type="date"
                value={filters.toDate}
                onChange={handleFilterChange('toDate')}
              />
            </div>
          </div>
        </Card>

        <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

        {/* Table */}
        <Card className="flex flex-col overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
              <Loader className="w-8 h-8 mb-4" />
              <p>Cargando auditoría...</p>
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
              <EmptyState icon={Search} title="Sin registros" message="No hay actividad de auditoría para los filtros seleccionados." />
            </div>
          ) : (
            <div className="p-0 overflow-x-auto min-h-[400px]">
              <table className="w-full text-sm text-left text-text-secondary min-w-[1280px]">
                <thead className="text-xs text-text-tertiary uppercase bg-surface-elevated border-b border-border-default">
                  <tr>
                    <th className="px-6 py-4 font-medium">Fecha</th>
                    <th className="px-6 py-4 font-medium">Usuario</th>
                    <th className="px-6 py-4 font-medium">Rol</th>
                    <th className="px-6 py-4 font-medium">Acción</th>
                    <th className="px-6 py-4 font-medium">Entidad</th>
                    <th className="px-6 py-4 font-medium">Entity ID</th>
                    <th className="px-6 py-4 font-medium">Evento</th>
                    <th className="px-6 py-4 font-medium">IP</th>
                    <th className="px-6 py-4 font-medium">User agent</th>
                    <th className="px-6 py-4 font-medium">Detalles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle bg-surface-base">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-overlay transition-colors duration-instant">
                      <td className="px-6 py-4 font-mono text-xs">{formatDateTime(log.timestamp)}</td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-text-primary">{log.user_name || 'Usuario eliminado'}</span>
                          <span className="text-xs text-text-secondary break-words">{log.user_email || log.user_id}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-elevated text-text-secondary border border-border-default">
                          {log.role || 'â€”'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={getBadgeVariant(log.action)}>
                          {ACTION_LABELS[log.action] || log.action}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 font-medium">{ENTITY_LABELS[log.entity] || log.entity}</td>
                      <td className="px-6 py-4 text-xs font-mono text-text-tertiary break-words">{log.entity_id || 'â€”'}</td>
                      <td className="px-6 py-4">{log.event_name || 'â€”'}</td>
                      <td className="px-6 py-4 font-mono text-xs">{log.ip || 'â€”'}</td>
                      <td className="px-6 py-4 text-xs text-text-tertiary max-w-[150px] truncate" title={log.user_agent}>{log.user_agent || 'â€”'}</td>
                      <td className="px-6 py-4 text-xs text-text-secondary max-w-[200px] truncate" title={detailsSummary(log.details)}>{detailsSummary(log.details)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          
          {/* Pagination */}
          {!loading && logs.length > 0 && (
            <div className="flex flex-col md:flex-row items-center justify-between p-4 border-t border-border-default bg-surface-elevated gap-4">
              <span className="text-sm text-text-secondary">
                Mostrando {logs.length} de {pagination.total.toLocaleString('es-AR')} registros
              </span>
              <div className="flex items-center gap-4">
                <Button variant="secondary" size="compact" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                  Anterior
                </Button>
                <span className="text-sm font-medium text-text-primary">
                  Página {pagination.page} de {Math.max(pagination.pages, 1)}
                </span>
                <Button variant="secondary" size="compact" onClick={() => setPage((p) => Math.min(pagination.pages || 1, p + 1))} disabled={page >= pagination.pages}>
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}

