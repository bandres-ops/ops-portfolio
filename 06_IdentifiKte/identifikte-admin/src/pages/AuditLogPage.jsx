import { useEffect, useMemo, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Search, RefreshCw, ShieldAlert, Filter, X, Eye } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Badge } from '../components/ui/Badge';
import { Loader } from '../components/ui/Loader';
import { Chip } from '../components/ui/Chip';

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
    timeStyle: 'medium',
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

export default function AuditLogPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null); // Para el Drawer de Detalle
  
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

  const handleClearFilter = (key) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: '' }));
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

  const activeFiltersCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* Header Compacto */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Auditoría Global</h1>
            <p className="text-text-secondary mt-1 font-medium text-sm">
              Trazabilidad de acciones administrativas y operativas de la plataforma.
            </p>
          </div>
          <button
            onClick={() => setRefreshKey(v => v + 1)}
            disabled={loading}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-input-background border border-border text-text-primary font-medium text-sm hover:bg-[#303538] transition-colors focus:outline-none focus:ring-2 focus:ring-[#00E887]/50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        {/* Resumen de actividad compacto */}
        <div className="bg-surface border border-border rounded-xl p-4 mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#00E887]/10 text-brand-primary flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-text-primary">Registro de actividad</h2>
              <p className="text-xs text-text-secondary font-medium">Consulta centralizada de todas las acciones de Superadmin.</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-right">
             <div>
                <span className="block text-xl font-black text-text-primary">{pagination.total.toLocaleString('es-AR')}</span>
                <span className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider">Eventos auditados</span>
             </div>
          </div>
        </div>

        {/* Barra de Controles */}
        <div className="flex flex-col md:flex-row items-center gap-4 mb-4">
          <div className="relative w-full md:w-96">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-secondary">
              <Search size={16} />
            </div>
            <input
              type="text"
              className="w-full h-10 pl-10 pr-4 bg-input-background border border-border rounded-lg text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all placeholder:text-[#929A9D] text-text-primary"
              placeholder="Buscar por usuario o acción..."
              value={filters.search}
              onChange={handleFilterChange('search')}
            />
          </div>
          
          <button
            onClick={() => setIsFiltersOpen(!isFiltersOpen)}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg border text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#00E887]/50 ${
              isFiltersOpen || activeFiltersCount > 0 
                ? 'bg-[#00E887]/10 border-[#00E887]/30 text-brand-primary' 
                : 'bg-input-background border-border text-text-primary hover:bg-[#303538]'
            }`}
          >
            <Filter size={16} />
            Filtros {activeFiltersCount > 0 && `(${activeFiltersCount})`}
          </button>
        </div>

        {/* Filtros Activos (Chips) */}
        {activeFiltersCount > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {filters.action && (
              <Chip onRemove={() => handleClearFilter('action')} className="bg-input-background text-text-primary border-border">
                <span className="text-text-secondary mr-1">Acción:</span> {ACTION_LABELS[filters.action]}
              </Chip>
            )}
            {filters.entity && (
              <Chip onRemove={() => handleClearFilter('entity')} className="bg-input-background text-text-primary border-border">
                <span className="text-text-secondary mr-1">Entidad:</span> {ENTITY_LABELS[filters.entity]}
              </Chip>
            )}
            {filters.eventId && (
              <Chip onRemove={() => handleClearFilter('eventId')} className="bg-input-background text-text-primary border-border">
                <span className="text-text-secondary mr-1">Evento ID:</span> {filters.eventId}
              </Chip>
            )}
            {filters.fromDate && (
              <Chip onRemove={() => handleClearFilter('fromDate')} className="bg-input-background text-text-primary border-border">
                <span className="text-text-secondary mr-1">Desde:</span> {new Date(filters.fromDate).toLocaleDateString('es-AR')}
              </Chip>
            )}
            {filters.toDate && (
              <Chip onRemove={() => handleClearFilter('toDate')} className="bg-input-background text-text-primary border-border">
                <span className="text-text-secondary mr-1">Hasta:</span> {new Date(filters.toDate).toLocaleDateString('es-AR')}
              </Chip>
            )}
            <button 
              onClick={resetFilters}
              className="text-xs font-bold text-danger hover:text-white px-2 transition-colors focus:outline-none"
            >
              Limpiar todos
            </button>
          </div>
        )}

        <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

        {/* Tabla Principal */}
        <div className="flex flex-col mt-4">
          <div className="overflow-x-auto min-h-[400px] bg-surface rounded-xl border border-border">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-64 text-text-secondary">
                <Loader className="w-8 h-8 mb-4" />
                <p className="text-sm font-medium">Cargando auditoría...</p>
              </div>
            ) : logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[400px] text-text-secondary text-center px-4 border-2 border-dashed border-border m-4 rounded-xl">
                <div className="w-12 h-12 rounded-full bg-input-background flex items-center justify-center mb-4">
                  <Search className="w-6 h-6 text-text-secondary" />
                </div>
                <h3 className="text-lg font-bold text-text-primary mb-1">No se encontraron registros</h3>
                <p className="text-sm">Probá cambiar los filtros o limpiar la búsqueda.</p>
              </div>
            ) : (
              <table className="w-full text-left text-sm min-w-[1000px]">
                <thead className="bg-[#25292B]/50 text-[11px] font-bold uppercase tracking-wider text-text-secondary sticky top-0 z-0">
                  <tr>
                    <th className="px-5 py-4 whitespace-nowrap">Fecha</th>
                    <th className="px-5 py-4 whitespace-nowrap">Usuario</th>
                    <th className="px-5 py-4 whitespace-nowrap">Rol</th>
                    <th className="px-5 py-4 whitespace-nowrap">Acción</th>
                    <th className="px-5 py-4 whitespace-nowrap">Entidad</th>
                    <th className="px-5 py-4 whitespace-nowrap">Evento</th>
                    <th className="px-5 py-4 whitespace-nowrap text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303538]">
                  {logs.map((log) => (
                    <tr 
                      key={log.id} 
                      onClick={() => setSelectedLog(log)}
                      className="hover:bg-[#25292B] transition-colors group cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if(e.key === 'Enter') setSelectedLog(log); }}
                    >
                      <td className="px-5 py-4 text-[13px] text-text-secondary font-mono">{formatDateTime(log.timestamp)}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-text-primary">{log.user_name || 'Usuario eliminado'}</span>
                          <span className="text-[11px] text-text-secondary break-words font-mono">{log.user_email || log.user_id}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#303538] text-text-primary border border-border uppercase">
                          {log.role || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={getBadgeVariant(log.action)}>
                          {ACTION_LABELS[log.action] || log.action}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-[13px] font-medium text-text-primary">{ENTITY_LABELS[log.entity] || log.entity}</td>
                      <td className="px-5 py-4 text-[13px] font-semibold text-text-primary">{log.event_name || '—'}</td>
                      <td className="px-5 py-4 text-right">
                         <div className="flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-bold text-text-secondary bg-[#303538]">
                               <Eye size={12} /> Ver detalle
                            </span>
                         </div>
                      </td>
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
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={loading || page <= 1}
                className="h-8 px-3 rounded bg-input-background border border-border text-text-primary text-xs font-medium hover:bg-[#303538] disabled:opacity-50 transition-colors"
              >
                Anterior
              </button>
              <span className="font-medium text-text-primary">{page} / {pagination.pages}</span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loading || page >= pagination.pages}
                className="h-8 px-3 rounded bg-input-background border border-border text-text-primary text-xs font-medium hover:bg-[#303538] disabled:opacity-50 transition-colors"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Drawer de Filtros */}
      {isFiltersOpen && (
        <div className="absolute inset-0 z-50 flex justify-end bg-black/50 transition-opacity duration-300">
           <div 
             className="w-full max-w-sm bg-surface border-l border-border h-full shadow-2xl flex flex-col slide-in-from-right-full"
             role="dialog"
             aria-modal="true"
             aria-labelledby="filters-title"
           >
              <div className="flex items-center justify-between p-6 border-b border-border">
                 <h2 id="filters-title" className="text-lg font-bold text-text-primary">Filtrar auditoría</h2>
                 <button onClick={() => setIsFiltersOpen(false)} className="p-2 text-text-secondary hover:text-[#F4F6F5] rounded-lg hover:bg-[#303538] transition-colors focus:outline-none">
                    <X size={20} />
                 </button>
              </div>
              <div className="p-6 flex-1 overflow-y-auto flex flex-col gap-5">
                 <div className="space-y-1.5">
                   <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Acción</label>
                   <select
                     className="w-full h-11 px-4 bg-input-background border border-border rounded-xl text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all text-text-primary"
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
                   <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Entidad</label>
                   <select
                     className="w-full h-11 px-4 bg-input-background border border-border rounded-xl text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all text-text-primary"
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
                   <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Evento ID</label>
                   <input
                     type="text"
                     className="w-full h-11 px-4 bg-input-background border border-border rounded-xl text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all placeholder:text-[#929A9D] text-text-primary"
                     placeholder="UUID del evento..."
                     value={filters.eventId}
                     onChange={handleFilterChange('eventId')}
                   />
                 </div>

                 <div className="space-y-1.5">
                   <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Desde</label>
                   <input
                     type="date"
                     className="w-full h-11 px-4 bg-input-background border border-border rounded-xl text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all text-text-primary"
                     value={filters.fromDate}
                     onChange={handleFilterChange('fromDate')}
                   />
                 </div>

                 <div className="space-y-1.5">
                   <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">Hasta</label>
                   <input
                     type="date"
                     className="w-full h-11 px-4 bg-input-background border border-border rounded-xl text-sm focus:outline-none focus:border-[#00E887]/50 focus:ring-1 focus:ring-[#00E887]/50 transition-all text-text-primary"
                     value={filters.toDate}
                     onChange={handleFilterChange('toDate')}
                   />
                 </div>
              </div>
              <div className="p-6 border-t border-border bg-surface flex gap-3">
                 <button 
                   onClick={() => { resetFilters(); setIsFiltersOpen(false); }}
                   className="flex-1 h-11 rounded-lg border border-border bg-input-background text-text-primary font-bold text-sm hover:bg-[#303538] transition-colors focus:outline-none"
                 >
                    Limpiar
                 </button>
                 <button 
                   onClick={() => setIsFiltersOpen(false)}
                   className="flex-1 h-11 rounded-lg bg-[#00E887] text-text-on-brand font-bold text-sm hover:bg-[#00E887]/90 transition-colors focus:outline-none"
                 >
                    Aplicar filtros
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Drawer de Detalle (Slide Over Lateral) */}
      {selectedLog && (
         <div className="absolute inset-0 z-50 flex justify-end bg-black/50 transition-opacity duration-300">
           <div 
             className="w-full max-w-2xl bg-surface border-l border-border h-full shadow-2xl flex flex-col slide-in-from-right-full"
             role="dialog"
             aria-modal="true"
             aria-labelledby="detail-title"
           >
              <div className="flex items-center justify-between p-6 border-b border-border">
                 <div>
                    <h2 id="detail-title" className="text-xl font-bold text-text-primary">Detalle de actividad</h2>
                    <p className="text-xs text-text-secondary mt-1 font-mono">{formatDateTime(selectedLog.timestamp)}</p>
                 </div>
                 <button onClick={() => setSelectedLog(null)} className="p-2 text-text-secondary hover:text-[#F4F6F5] rounded-lg hover:bg-[#303538] transition-colors focus:outline-none">
                    <X size={20} />
                 </button>
              </div>
              
              <div className="p-6 flex-1 overflow-y-auto space-y-8">
                 {/* Metadata */}
                 <div className="grid grid-cols-2 gap-6 bg-input-background p-5 rounded-xl border border-border">
                    <div>
                       <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">Acción</label>
                       <Badge variant={getBadgeVariant(selectedLog.action)}>
                         {ACTION_LABELS[selectedLog.action] || selectedLog.action}
                       </Badge>
                    </div>
                    <div>
                       <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">Entidad</label>
                       <span className="text-sm font-semibold text-text-primary">{ENTITY_LABELS[selectedLog.entity] || selectedLog.entity}</span>
                    </div>
                    <div className="col-span-2">
                       <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">Entity ID</label>
                       <code className="text-xs text-brand-primary font-mono break-all bg-surface px-2 py-1 rounded border border-border select-all">
                         {selectedLog.entity_id || '—'}
                       </code>
                    </div>
                 </div>

                 {/* User */}
                 <div>
                    <h3 className="text-sm font-bold text-text-primary mb-3 flex items-center gap-2 border-b border-border pb-2">Información del Usuario</h3>
                    <div className="grid grid-cols-2 gap-6">
                       <div>
                          <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">Nombre</label>
                          <span className="text-sm text-text-primary font-medium">{selectedLog.user_name || 'Usuario eliminado'}</span>
                       </div>
                       <div>
                          <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">Rol</label>
                          <span className="text-sm text-text-primary font-medium uppercase">{selectedLog.role || '—'}</span>
                       </div>
                       <div className="col-span-2">
                          <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">User ID / Email</label>
                          <code className="text-xs text-text-secondary font-mono break-all">{selectedLog.user_email || selectedLog.user_id}</code>
                       </div>
                    </div>
                 </div>

                 {/* Network / Technical */}
                 <div>
                    <h3 className="text-sm font-bold text-text-primary mb-3 flex items-center gap-2 border-b border-border pb-2">Datos Técnicos</h3>
                    <div className="grid grid-cols-1 gap-4">
                       <div>
                          <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">IP Address</label>
                          <span className="text-sm text-text-primary font-mono">{selectedLog.ip || '—'}</span>
                       </div>
                       <div>
                          <label className="block text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1">User Agent</label>
                          <p className="text-xs text-text-secondary break-words bg-input-background p-3 rounded-lg border border-border">
                            {selectedLog.user_agent || '—'}
                          </p>
                       </div>
                    </div>
                 </div>

                 {/* Extra Details */}
                 {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                   <div>
                      <h3 className="text-sm font-bold text-text-primary mb-3 flex items-center gap-2 border-b border-border pb-2">Payload / Detalles completos</h3>
                      <pre className="bg-background p-4 rounded-xl border border-border text-[11px] font-mono text-brand-primary overflow-x-auto whitespace-pre-wrap break-words">
                         {JSON.stringify(selectedLog.details, null, 2)}
                      </pre>
                   </div>
                 )}
              </div>
           </div>
         </div>
      )}
    </div>
  );
}
