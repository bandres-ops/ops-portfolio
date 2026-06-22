import { useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, Filter } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import './AuditLogPage.css';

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

const badgeClassByAction = (action) => {
  if (action === 'login' || action === 'create_event' || action === 'create_staff') return 'audit-badge-success';
  if (action === 'logout' || action === 'archive_event' || action === 'deactivate_staff') return 'audit-badge-warning';
  if (action === 'mark_paid' || action === 'checkin_qr') return 'audit-badge-info';
  return 'audit-badge-default';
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
        setLogs(response.data.data.logs || []);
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
    <div className="layout">
      <Sidebar />
      <main className="main-content audit-log-page">
        <div className="page-header">
          <div>
            <h1 className="page-title">Auditoría</h1>
            <p className="page-subtitle">Consulta centralizada de acciones administrativas y operativas.</p>
          </div>
          <button className="btn-secondary" onClick={() => setRefreshKey((value) => value + 1)}>
            <RefreshCw size={15} />
            Actualizar
          </button>
        </div>

        <div className="audit-hero card">
          <div className="audit-hero-copy">
            <div className="audit-hero-icon">
              <ShieldAlert size={22} />
            </div>
            <div>
              <h2>Registro de actividad</h2>
              <p>Usuario, rol, acción, entidad, IP y agente quedan trazados para cada operación clave.</p>
            </div>
          </div>
          <div className="audit-hero-meta">
            <div className="audit-hero-stat">
              <span className="audit-hero-stat-value">{pagination.total.toLocaleString('es-AR')}</span>
              <span className="audit-hero-stat-label">Eventos auditados</span>
            </div>
            <div className="audit-hero-stat">
              <span className="audit-hero-stat-value">{pagination.pages}</span>
              <span className="audit-hero-stat-label">Páginas</span>
            </div>
          </div>
        </div>

        <section className="audit-filters card">
          <div className="audit-filters-header">
            <div className="section-title-row">
              <Filter size={16} />
              <h2 className="section-title">Filtros</h2>
            </div>
            <button className="btn-secondary" onClick={resetFilters}>
              Limpiar
            </button>
          </div>

          <div className="audit-filter-grid">
            <label className="audit-filter-field">
              <span>Buscar</span>
              <div className="input-with-icon">
                <Search size={15} className="input-icon" />
                <input
                  type="text"
                  className="input-field"
                  placeholder="Usuario, acción, IP o agente"
                  value={filters.search}
                  onChange={handleFilterChange('search')}
                />
              </div>
            </label>

            <label className="audit-filter-field">
              <span>Acción</span>
              <select className="input-field" value={filters.action} onChange={handleFilterChange('action')}>
                <option value="">Todas</option>
                {ACTION_OPTIONS.filter(Boolean).map((action) => (
                  <option key={action} value={action}>
                    {ACTION_LABELS[action]}
                  </option>
                ))}
              </select>
            </label>

            <label className="audit-filter-field">
              <span>Entidad</span>
              <select className="input-field" value={filters.entity} onChange={handleFilterChange('entity')}>
                <option value="">Todas</option>
                {ENTITY_OPTIONS.filter(Boolean).map((entity) => (
                  <option key={entity} value={entity}>
                    {ENTITY_LABELS[entity]}
                  </option>
                ))}
              </select>
            </label>

            <label className="audit-filter-field">
              <span>Evento ID</span>
              <input
                type="text"
                className="input-field"
                placeholder="UUID de evento"
                value={filters.eventId}
                onChange={handleFilterChange('eventId')}
              />
            </label>

            <label className="audit-filter-field">
              <span>Desde</span>
              <input
                type="date"
                className="input-field"
                value={filters.fromDate}
                onChange={handleFilterChange('fromDate')}
              />
            </label>

            <label className="audit-filter-field">
              <span>Hasta</span>
              <input
                type="date"
                className="input-field"
                value={filters.toDate}
                onChange={handleFilterChange('toDate')}
              />
            </label>
          </div>
        </section>

        <PageErrorBanner
          message={error}
          onRetry={() => setRefreshKey((value) => value + 1)}
        />

        <section className="audit-table card">
          {loading ? (
            <div className="loading-state">Cargando auditoría...</div>
          ) : logs.length === 0 ? (
            <div className="empty-state">No hay registros para los filtros seleccionados.</div>
          ) : (
            <>
              <div className="audit-table-wrapper">
                <table className="data-table audit-table-grid">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Usuario</th>
                      <th>Rol</th>
                      <th>Acción</th>
                      <th>Entidad</th>
                      <th>Entity ID</th>
                      <th>Evento</th>
                      <th>IP</th>
                      <th>User agent</th>
                      <th>Detalles</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="td-mono">{formatDateTime(log.timestamp)}</td>
                        <td>
                          <div className="audit-user-cell">
                            <span className="audit-user-name">{log.user_name || 'Usuario eliminado'}</span>
                            <span className="audit-user-email">{log.user_email || log.user_id}</span>
                          </div>
                        </td>
                        <td>
                          <span className="audit-role-pill">{log.role || '—'}</span>
                        </td>
                        <td>
                          <span className={`audit-action-pill ${badgeClassByAction(log.action)}`}>
                            {ACTION_LABELS[log.action] || log.action}
                          </span>
                        </td>
                        <td>{ENTITY_LABELS[log.entity] || log.entity}</td>
                        <td className="audit-entity-id">{log.entity_id || '—'}</td>
                        <td>{log.event_name || '—'}</td>
                        <td className="td-mono">{log.ip || '—'}</td>
                        <td className="audit-user-agent">{log.user_agent || '—'}</td>
                        <td className="audit-details-cell">{detailsSummary(log.details)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="audit-pagination">
                <div className="audit-pagination-meta">
                  Mostrando {logs.length} de {pagination.total.toLocaleString('es-AR')} registros
                </div>
                <div className="audit-pagination-actions">
                  <button className="btn-secondary" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}>
                    Anterior
                  </button>
                  <span className="audit-page-indicator">
                    Página {pagination.page} de {Math.max(pagination.pages, 1)}
                  </span>
                  <button
                    className="btn-secondary"
                    onClick={() => setPage((value) => Math.min(pagination.pages || 1, value + 1))}
                    disabled={page >= pagination.pages}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
