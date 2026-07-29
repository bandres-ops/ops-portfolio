import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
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

export default function EventAuditLogsPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');

  const queryParams = useMemo(() => ({
    page,
    limit: 50,
    search: search || undefined,
  }), [page, search]);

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
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Auditoría del Evento</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Historial de acciones de tu equipo.</p>
          </div>
          <Button variant="secondary" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </Button>
        </div>

        {error && <PageErrorBanner message={error} className="mb-6" />}

        <Card elevated className="flex flex-col h-full md:h-[calc(100vh-200px)]">
          <div className="p-4 border-b border-border-default bg-surface-elevated rounded-t-xl">
            <div className="flex items-center gap-4">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" />
                <Input
                  type="text"
                  placeholder="Buscar usuario o acción..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9 h-10 w-full"
                />
              </div>
            </div>
          </div>

          {loading && logs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-12">
              <Loader size="lg" />
            </div>
          ) : !loading && logs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState
                icon={ShieldAlert}
                title="Sin resultados"
                description={search ? "No se encontraron logs que coincidan con tu búsqueda." : "Aún no hay acciones registradas."}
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
                      <td className="px-6 py-4 text-xs font-mono text-text-tertiary break-words">{log.entity_id || '—'}</td>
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
