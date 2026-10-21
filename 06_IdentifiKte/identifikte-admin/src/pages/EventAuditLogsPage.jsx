import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { CalendarDays, ChevronRight, Filter, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterDrawer, FilterChip } from '../components/ui/FilterDrawer';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ReportSelect } from '../components/ui/ReportSelect';
import { AuditDetailDrawer } from '../components/audit/AuditDetailDrawer';
import { ACTION_LABELS, getActionLabel, getEntityLabel, getBadgeVariant, getActionIcon } from '../components/audit/auditConstants';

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

const ACTIVITY_CATEGORY_OPTIONS = [
  { value: 'all', label: 'Todas las actividades' },
  { value: 'access', label: 'Accesos y check-ins' },
  { value: 'payments', label: 'Cobros y reembolsos' },
  { value: 'settings', label: 'Configuración del evento' },
  { value: 'team', label: 'Equipo' },
];

const DETAIL_FIELD_LABELS = {
  name: 'nombre',
  status: 'estado',
  start_date: 'fecha de inicio',
  end_date: 'fecha de finalización',
  location: 'ubicación',
  settings: 'configuración',
  ticket_type: 'tipo de entrada',
  ticket_price: 'importe de la entrada',
  payment_status: 'estado del pago',
  email: 'correo electrónico',
  phone: 'teléfono',
  capacity: 'capacidad',
};

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatRelativeTime = (value) => {
  if (!value) return '—';
  const diffMinutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (diffMinutes < 1) return 'Ahora';
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`;
};

const getActivityCategory = (log) => {
  const action = String(log.action || '').toLowerCase();
  const entity = String(log.entity || '').toLowerCase();
  if (action.includes('login') || action.includes('password') || action.includes('medical') || action.includes('checkin') || entity === 'auth') return 'access';
  if (action.includes('paid') || action.includes('payment') || action.includes('refund') || action.includes('chargeback')) return 'payments';
  if (action.includes('staff') || entity === 'staff') return 'team';
  if (action.includes('event') || action.includes('route') || entity === 'event' || entity === 'organization') return 'settings';
  return 'all';
};

const getChangedFields = (changedFields) => {
  if (!Array.isArray(changedFields)) return [];
  return changedFields
    .map((field) => {
      if (typeof field === 'string') return DETAIL_FIELD_LABELS[field] || field.replaceAll('_', ' ');
      return field?.label || DETAIL_FIELD_LABELS[field?.field] || field?.field;
    })
    .filter(Boolean)
    .slice(0, 3);
};

const getActivityDetail = (log) => {
  const details = log.details && typeof log.details === 'object' ? log.details : {};
  const action = String(log.action || '').toLowerCase();
  const registrationName = log.registration_name || details.registration_name || details.attendee_name || details.full_name;
  const ticketType = log.registration_ticket_type || details.ticket_type;
  const changedFields = getChangedFields(details.changed_fields);

  if (action === 'checkin_qr') {
    return registrationName
      ? `${registrationName}${ticketType ? ` · ${ticketType}` : ''}`
      : 'Se validó una entrada en el acceso';
  }
  if (action === 'mark_paid') {
    return registrationName ? `Pago confirmado: ${registrationName}` : 'Pago confirmado para una inscripción';
  }
  if (action.includes('refund')) {
    return registrationName ? `Reembolso de ${registrationName}` : 'Se registró un reembolso';
  }
  if (action.includes('reject')) {
    return registrationName ? `Inscripción rechazada: ${registrationName}` : 'Se rechazó una inscripción';
  }
  if (action.includes('route')) {
    return details.name || details.route_name ? `Ruta: ${details.name || details.route_name}` : 'Se actualizó una ruta de acceso';
  }
  if (changedFields.length) return `Modificó: ${changedFields.join(', ')}`;
  if (details.next_status) return `Nuevo estado: ${details.next_status}`;
  if (details.name) return String(details.name);
  return `Acción registrada en ${getEntityLabel(log.entity).toLowerCase()}`;
};

const getActivitySentence = (log) => {
  const actor = log.user_name || 'El sistema';
  const label = getActionLabel(log.action);
  if (String(log.action || '').toLowerCase() === 'checkin_qr') return `${actor} registró un check-in`;
  if (String(log.action || '').toLowerCase() === 'mark_paid') return `${actor} aprobó un pago`;
  return `${actor} realizó: ${label}`;
};

const needsAuditDetail = (log) => {
  const action = String(log.action || '').toLowerCase();
  const details = log.details && typeof log.details === 'object' ? log.details : {};
  const changedFields = Array.isArray(details.changed_fields) ? details.changed_fields : [];
  const hasComparison = changedFields.some((field) => field && typeof field === 'object' && ('before' in field || 'after' in field));
  const isFinancialDecision = ['refund', 'cancel', 'reject', 'chargeback'].some((term) => action.includes(term));
  const isAutomationFailure = action.includes('automation') && (action.includes('fail') || ['error', 'failed', 'failure'].includes(String(log.status || details.status || '').toLowerCase()));
  const isSensitiveSecurityAction = ['login', 'logout', 'password', 'medical', 'emergency_control'].some((term) => action.includes(term));
  return hasComparison || isFinancialDecision || isAutomationFailure || isSensitiveSecurityAction;
};

const getRelatedRecordPath = (eventId, log) => (
  String(log.entity || '').toLowerCase() === 'registration' && log.entity_id
    ? `/event/${eventId}?registration=${encodeURIComponent(log.entity_id)}`
    : null
);



export default function EventAuditLogsPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [activityCategory, setActivityCategory] = useState('all');
  const [activityImportance, setActivityImportance] = useState('all');
  const [datePreset, setDatePreset] = useState('today');
  
  const [filters, setFilters] = useState({
    search: '',
    action: '',
    role: '',
    fromDate: todayISO(),
    toDate: todayISO(),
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
    setActivityCategory('all');
    setActivityImportance('all');
    setDatePreset('all');
    setPage(1);
  };

  const hasActiveFilters = Boolean(filters.search || filters.action || filters.role || activityCategory !== 'all' || activityImportance !== 'all' || datePreset === 'all' && (filters.fromDate || filters.toDate));
  const visibleLogs = useMemo(() => logs
    .filter((log) => activityCategory === 'all' || getActivityCategory(log) === activityCategory)
    .filter((log) => activityImportance !== 'important' || ['payments', 'access', 'settings'].includes(getActivityCategory(log))), [activityCategory, activityImportance, logs]);

  const applyDatePreset = (preset) => {
    setDatePreset(preset);
    if (preset === 'all') {
      setFilters((current) => ({ ...current, fromDate: '', toDate: '' }));
    } else {
      const date = new Date();
      if (preset === 'week') date.setDate(date.getDate() - 6);
      if (preset === 'month') date.setDate(date.getDate() - 29);
      const fromDate = date.toISOString().slice(0, 10);
      const toDate = todayISO();
      setFilters((current) => ({ ...current, fromDate, toDate }));
    }
    setPage(1);
  };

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
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">

        {/* Header */}
        <PageHeader
          badge="Trazabilidad"
          title="Actividad del evento"
          subtitle="Revisá las acciones relevantes de tu equipo y del sistema."
          actions={
            <Button
              variant="primary"
              className="min-h-11 px-5"
              onClick={() => setRefreshKey((v) => v + 1)} 
              disabled={loading}
            >
              <RefreshCw size={18} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Actualizar</span>
            </Button>
          }
        />

        {error && <PageErrorBanner message={error} className="mb-8" />}

        <section className="mb-5 rounded-xl border border-border bg-surface p-3 md:p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="w-full xl:max-w-[26rem]">
              <Input
                type="text"
                aria-label="Buscar registros de auditoría por persona, acción o registro"
                placeholder="Buscar persona, acción o registro..."
                value={filters.search}
                onChange={(e) => { setFilters(f => ({ ...f, search: e.target.value })); setPage(1); }}
                leftIcon={<Search size={18} />}
              />
            </div>
            <Button
              variant="outline"
              className="min-h-11 shrink-0 justify-center px-4"
              leftIcon={<Filter size={18} />}
              onClick={() => setIsFilterDrawerOpen(true)}
            >
              Filtros
              {(activityCategory !== 'all' || filters.action || filters.role || filters.fromDate || filters.toDate) ? ' ·' : ''}
            </Button>
            <ReportSelect
              className="w-full sm:w-56"
              label="Período de actividad"
              icon={CalendarDays}
              value={datePreset}
              onChange={applyDatePreset}
              options={[
                { value: 'today', label: 'Hoy' },
                { value: 'week', label: 'Últimos 7 días' },
                { value: 'month', label: 'Últimos 30 días' },
                { value: 'all', label: 'Todo el historial' },
              ]}
            />
            <div className="flex min-h-11 w-full rounded-xl border border-border bg-background p-1 xl:ml-auto xl:w-auto">
              <button
                type="button"
                onClick={() => setActivityImportance('all')}
                aria-pressed={activityImportance === 'all'}
                className={`min-h-9 flex-1 rounded-lg px-4 text-sm font-semibold transition-colors ${activityImportance === 'all' ? 'bg-brand-primary text-background' : 'text-text-secondary hover:text-text-primary'}`}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setActivityImportance('important')}
                aria-pressed={activityImportance === 'important'}
                className={`min-h-9 flex-1 rounded-lg px-4 text-sm font-semibold transition-colors ${activityImportance === 'important' ? 'bg-brand-primary text-background' : 'text-text-secondary hover:text-text-primary'}`}
              >
                Importantes
              </button>
            </div>
          </div>
        </section>

        <div className="mb-4">
          <p className="text-sm text-text-secondary">
            {pagination.total.toLocaleString('es-AR')} acciones registradas
            <span className="px-2 text-text-muted" aria-hidden="true">·</span>
            Última actualización: {loading ? 'actualizando…' : 'recién'}
          </p>
        </div>

        <div className="mb-8 overflow-hidden rounded-xl border border-border bg-surface">

          {/* Active Filters Bar */}
          {hasActiveFilters && (
            <div className="px-5 py-3 border-b border-border-subtle bg-background flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-text-muted uppercase tracking-wider mr-2">Filtros:</span>
              {filters.search && <FilterChip label="Búsqueda" value={filters.search} onRemove={() => setFilters(f => ({...f, search: ''}))} />}
              {filters.action && <FilterChip label="Acción" value={ACTION_LABELS[filters.action] || filters.action} onRemove={() => setFilters(f => ({...f, action: ''}))} />}
              {filters.role && <FilterChip label="Rol" value={filters.role} onRemove={() => setFilters(f => ({...f, role: ''}))} />}
              {activityCategory !== 'all' && <FilterChip label="Tipo" value={ACTIVITY_CATEGORY_OPTIONS.find((option) => option.value === activityCategory)?.label || activityCategory} onRemove={() => setActivityCategory('all')} />}
              {filters.fromDate && <FilterChip label="Desde" value={filters.fromDate} onRemove={() => setFilters(f => ({...f, fromDate: ''}))} />}
              {filters.toDate && <FilterChip label="Hasta" value={filters.toDate} onRemove={() => setFilters(f => ({...f, toDate: ''}))} />}
              <button className="text-xs text-brand-primary hover:text-brand-green/80 font-medium ml-2" onClick={resetFilters}>
                Limpiar todos
              </button>
            </div>
          )}

          {/* Table */}
          <div className="bg-background min-h-[400px]">
            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={8} columns={5} />
              </div>
            ) : !loading && visibleLogs.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="Sin resultados"
                message={hasActiveFilters ? 'No hay logs que coincidan con los filtros.' : 'Aún no hay acciones registradas para este evento.'}
                compact={false}
              />
            ) : (
              <div className="divide-y divide-border-subtle">
                {visibleLogs.map((log) => {
                  const Icon = getActionIcon(log.action);
                  const actor = log.user_name || 'Sistema';
                  const detail = getActivityDetail(log);
                  const hasDetail = needsAuditDetail(log);
                  const relatedRecordPath = getRelatedRecordPath(eventId, log);
                  const RowTag = hasDetail || relatedRecordPath ? 'button' : 'div';
                  return (
                    <RowTag
                      key={log.id}
                      {...(RowTag === 'button' ? { type: 'button' } : {})}
                      {...(hasDetail ? { onClick: () => setSelectedLog(log), 'aria-label': `Ver detalle de ${getActivitySentence(log)}` } : relatedRecordPath ? { onClick: () => navigate(relatedRecordPath), 'aria-label': `Ver inscripción relacionada con ${getActivitySentence(log)}` } : {})}
                      className={`group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 text-left transition-colors sm:grid-cols-[auto_minmax(12rem,1.35fr)_minmax(10rem,0.8fr)_minmax(7rem,0.55fr)_minmax(12rem,1fr)_auto] sm:gap-4 sm:px-5 ${hasDetail || relatedRecordPath ? 'hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary' : ''}`}
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${getBadgeVariant(log.action) === 'warning' ? 'bg-warning/15 text-warning' : getBadgeVariant(log.action) === 'success' ? 'bg-brand-primary/15 text-brand-primary' : 'bg-info/15 text-info'}`}>
                        <Icon size={19} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-text-primary">{getActivitySentence(log)}</span>
                        <span className="mt-1 block text-xs text-text-secondary sm:hidden">{formatRelativeTime(log.timestamp)} · {detail}</span>
                      </span>
                      <span className="hidden min-w-0 items-center gap-2 sm:flex">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-input-background text-xs font-bold text-text-secondary">{actor.slice(0, 2).toUpperCase()}</span>
                        <span className="min-w-0"><span className="block truncate text-sm font-medium text-text-primary">{actor}</span><span className="block truncate text-xs text-text-secondary">{log.role || 'Sistema'}</span></span>
                      </span>
                      <span className="hidden text-sm text-text-secondary sm:block">{formatRelativeTime(log.timestamp)}</span>
                      <span className="hidden min-w-0 border-l border-border-subtle pl-4 text-sm text-text-secondary sm:block"><span className="block truncate">{detail}</span></span>
                      {(hasDetail || relatedRecordPath) && <ChevronRight size={19} className="text-text-muted transition-colors group-hover:text-text-primary" aria-hidden="true" />}
                    </RowTag>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          {!loading && logs.length > 0 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-surface-elevated">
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
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Tipo de actividad</label>
              <select
                value={activityCategory}
                onChange={(e) => { setActivityCategory(e.target.value); setPage(1); }}
                className="w-full bg-input-background border border-border rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                {ACTIVITY_CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Acción</label>
              <select
                value={filters.action}
                onChange={(e) => { setFilters((f) => ({ ...f, action: e.target.value })); setPage(1); }}
                className="w-full bg-input-background border border-border rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
              >
                {ACTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-secondary uppercase tracking-wider">Rol de usuario</label>
              <select
                value={filters.role}
                onChange={(e) => { setFilters((f) => ({ ...f, role: e.target.value })); setPage(1); }}
                className="w-full bg-input-background border border-border rounded-[10px] px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-brand-green focus:ring-1 focus:ring-brand-green/30"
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

        <AuditDetailDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />

      </main>
    </div>
  );
}
