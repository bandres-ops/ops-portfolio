import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, Filter, History } from 'lucide-react';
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
  { value: '', label: 'Todas' },
  { value: 'checkin_qr', label: 'Check-in QR' },
  { value: 'mark_paid', label: 'Marcar pago' },
  { value: 'create_staff', label: 'Crear staff' },
  { value: 'edit_staff', label: 'Editar staff' },
  { value: 'deactivate_staff', label: 'Desactivar staff' },
  { value: 'reset_staff_password', label: 'Reset contraseña' },
  { value: 'reveal_medical_info', label: 'Ver info médica' },
];

const ROLE_OPTIONS = [
  { value: '', label: 'Todos' },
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
  if (['login', 'create_event', 'create_staff'].includes(action)) return 'success';
  if (['logout', 'archive_event', 'deactivate_staff'].includes(action)) return 'warning';
  if (['checkin_qr'].includes(action)) return 'primary';
  if (['mark_paid'].includes(action)) return 'success';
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

export default function EventAuditLogsPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [filtersOpen, setFiltersOpen] = useState(true);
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

    return () => {
      cancelled = true;
    };
  }, [eventId, queryParams, refreshKey, toast]);

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Auditoría del Evento</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Historial de acciones de tu equipo en este evento.</p>
          </div>
          <Button variant="secondary" onClick={() => setRefreshKey((v) => v + 1)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        </div>

        {error && <PageErrorBanner message={error} className="mb-6" />}

        {/* Hero Card */}
        <div className="bg-surface-base border border-border-default rounded-[24px] p-6 lg:p-8 mb-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 shadow-sm">
          <div className="flex items-start gap-5">
            <div className="w-14 h-14 rounded-2xl bg-brand-primary text-text-inverse flex items-center justify-center shrink-0 shadow-md">
              <History size={26} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary mb-1.5">Registro de actividad</h2>
              <p className="text-text-secondary max-w-2xl font-medium leading-relaxed">
                Cada escaneo, pago, acción de staff y modificación queda registrado con su usuario, rol, fecha e IP.
              </p>
            </div>
          </div>
          <div className="flex gap-4 w-full lg:w-auto">
            <div className="flex-1 lg:min-w-[140px] p-4 bg-surface-elevated border border-border-subtle rounded-xl shadow-sm">
              <span className="block text-3xl font-black text-text-primary tracking-tight">{pagination.total.toLocaleString('es-AR')}</span>
              <span className="block text-[11px] font-bold text-text-secondary mt-1 uppercase tracking-widest">Acciones registradas</span>
            </div>
            <div className="flex-1 lg:min-w-[140px] p-4 bg-surface-elevated border border-border-subtle rounded-xl shadow-sm">
              <span className="block text-3xl font-black text-text-primary tracking-tight">{pagination.totalPages || 0}</span>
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
              {hasActiveFilters && (
                <span className="ml-1 px-2 py-0.5 rounded-full text-xs font-bold bg-brand-primary text-text-inverse">Activos</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="compact" onClick={resetFilters}>Limpiar</Button>
              <Button variant="ghost" size="compact" onClick={() => setFiltersOpen((v) => !v)}>
                {filtersOpen ? 'Ocultar' : 'Mostrar'}
              </Button>
            </div>
          </div>

          {filtersOpen && (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-text-primary">Buscar</label>
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Usuario, acción..."
                    value={filters.search}
                    onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1); }}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-text-primary">Acción</label>
                <select
                  value={filters.action}
                  onChange={(e) => { setFilters((f) => ({ ...f, action: e.target.value })); setPage(1); }}
                  className="w-full h-10 rounded-lg border border-border-default bg-surface-base text-text-primary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
                >
                  {ACTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-text-primary">Rol</label>
                <select
                  value={filters.role}
                  onChange={(e) => { setFilters((f) => ({ ...f, role: e.target.value })); setPage(1); }}
                  className="w-full h-10 rounded-lg border border-border-default bg-surface-base text-text-primary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
                >
                  {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-text-primary">Desde</label>
                <Input type="date" value={filters.fromDate} onChange={(e) => { setFilters((f) => ({ ...f, fromDate: e.target.value })); setPage(1); }} />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-text-primary">Hasta</label>
                <Input type="date" value={filters.toDate} onChange={(e) => { setFilters((f) => ({ ...f, toDate: e.target.value })); setPage(1); }} />
              </div>
            </div>
          )}
        </Card>

        {/* Table */}
        <Card elevated className="flex flex-col h-full md:h-[calc(100vh-580px)]">
          {loading && logs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-12">
              <Loader size="lg" />
            </div>
          ) : !loading && logs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState
                icon={ShieldAlert}
                title="Sin resultados"
                description={hasActiveFilters ? 'No hay logs que coincidan con los filtros.' : 'Aún no hay acciones registradas para este evento.'}
              />
            </div>
          ) : (
            <div className="flex-1 overflow-auto custom-scrollbar">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 bg-surface-elevated text-xs uppercase text-text-secondary border-b border-border-default z-10 shadow-sm">
                  <tr>
                    <th className="px-6 py-4 font-medium">Fecha</th>
                    <th className="px-6 py-4 font-medium">Usuario</th>
                    <th className="px-6 py-4 font-medium">Rol</th>
                    <th className="px-6 py-4 font-medium">Acción</th>
                    <th className="px-6 py-4 font-medium">Entidad</th>
                    <th className="px-6 py-4 font-medium">Entity ID</th>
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
                          {log.role || '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={getBadgeVariant(log.action)}>
                          {ACTION_LABELS[log.action] || log.action}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 font-medium">{ENTITY_LABELS[log.entity] || log.entity}</td>
                      <td className="px-6 py-4 text-xs font-mono text-text-tertiary break-words max-w-[180px] truncate" title={log.entity_id}>{log.entity_id || '—'}</td>
                      <td className="px-6 py-4 text-xs text-text-secondary max-w-[200px] truncate" title={detailsSummary(log.details)}>{detailsSummary(log.details)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && logs.length > 0 && (
            <div className="flex flex-col md:flex-row items-center justify-between p-4 border-t border-border-default bg-surface-elevated gap-4">
              <span className="text-sm text-text-secondary">
                Mostrando {logs.length} de {pagination.total?.toLocaleString('es-AR')} registros
              </span>
              <div className="flex items-center gap-4">
                <Button variant="secondary" size="compact" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                  Anterior
                </Button>
                <span className="text-sm font-medium text-text-primary">
                  Página {pagination.page} de {Math.max(pagination.totalPages, 1)}
                </span>
                <Button variant="secondary" size="compact" onClick={() => setPage((p) => Math.min(pagination.totalPages || 1, p + 1))} disabled={page >= pagination.totalPages}>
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
