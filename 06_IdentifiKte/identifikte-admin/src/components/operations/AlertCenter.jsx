import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Eye, RefreshCw, ShieldAlert, UserRound } from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';

const STATUS_LABELS = { OPEN: 'Abierta', ACKNOWLEDGED: 'Reconocida', RESOLVED: 'Resuelta' };
const SOURCE_LABELS = { gps: 'GPS', capacity: 'Capacidad', incident: 'Incidente', checkpoint: 'Checkpoint', automation: 'Automations', system: 'Sistema', vehicle: 'Vehículo' };
const SEVERITY_VARIANTS = { CRITICAL: 'error', WARNING: 'warning', INFO: 'default' };
const formatRelative = (value) => { if (!value) return 'Sin fecha'; const minutes = Math.floor(Math.max(0, Date.now() - new Date(value).getTime()) / 60000); if (minutes < 1) return 'Ahora'; if (minutes < 60) return `Hace ${minutes} min`; return `Hace ${Math.floor(minutes / 60)} h`; };
const formatDate = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : 'Sin fecha';

function AlertDetail({ alert, staff, loading, onClose, onCommand, onOpenEntity }) {
  const [assignedStaffId, setAssignedStaffId] = useState(alert?.assignedTo?.id || '');
  const [resolutionNote, setResolutionNote] = useState(alert?.resolutionNote || '');
  useEffect(() => { setAssignedStaffId(alert?.assignedTo?.id || ''); setResolutionNote(alert?.resolutionNote || ''); }, [alert]);
  if (!alert) return null;
  const closed = alert.status === 'RESOLVED';
  return <Dialog isOpen={Boolean(alert)} onClose={onClose} title={alert.title} description={`${SOURCE_LABELS[alert.sourceType] || alert.sourceType} · ${STATUS_LABELS[alert.status]}`} size="wide">
    <div className="flex flex-wrap gap-2"><Badge variant={SEVERITY_VARIANTS[alert.severity] || 'default'}>{alert.severity}</Badge><Badge variant={alert.status === 'RESOLVED' ? 'success' : alert.status === 'ACKNOWLEDGED' ? 'info' : 'warning'}>{STATUS_LABELS[alert.status]}</Badge></div>
    <p className="mt-4 text-sm text-text-secondary">{alert.message}</p>
    <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-text-muted">Creada</dt><dd className="mt-1 text-text-primary">{formatDate(alert.createdAt)}</dd></div><div><dt className="text-xs text-text-muted">Asignación</dt><dd className="mt-1 text-text-primary">{alert.assignedTo?.name || 'Sin asignar'}</dd></div>{alert.acknowledgedBy && <div><dt className="text-xs text-text-muted">Reconocida por</dt><dd className="mt-1 text-text-primary">{alert.acknowledgedBy.name} · {formatDate(alert.acknowledgedAt)}</dd></div>}{alert.resolvedBy && <div><dt className="text-xs text-text-muted">Resuelta por</dt><dd className="mt-1 text-text-primary">{alert.resolvedBy.name} · {formatDate(alert.resolvedAt)}</dd></div>}</dl>
    {alert.vehicleOffline && <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-text-muted">Vehículo</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.name || 'Vehículo'}</dd></div><div><dt className="text-xs text-text-muted">Sin señal desde</dt><dd className="mt-1 text-text-primary">{formatDate(alert.vehicleOffline.offlineSince)}</dd></div><div><dt className="text-xs text-text-muted">Umbral</dt><dd className="mt-1 text-text-primary">{alert.vehicleOffline.thresholdMinutes} minutos</dd></div><div><dt className="text-xs text-text-muted">Ruta</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.route?.name || 'Sin ruta'}</dd></div></dl>}
    {alert.vehicleStopped && <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-text-muted">Vehículo</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.name || 'Vehículo'}</dd></div><div><dt className="text-xs text-text-muted">Detenido desde</dt><dd className="mt-1 text-text-primary">{formatDate(alert.vehicleStopped.startedAt)}</dd></div><div><dt className="text-xs text-text-muted">Umbral</dt><dd className="mt-1 text-text-primary">{alert.vehicleStopped.thresholdMinutes} minutos</dd></div><div><dt className="text-xs text-text-muted">Ruta</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.route?.name || 'Sin ruta'}</dd></div></dl>}
    {alert.vehicleDeviation && <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-text-muted">Vehículo</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.name || 'Vehículo'}</dd></div><div><dt className="text-xs text-text-muted">Desviado desde</dt><dd className="mt-1 text-text-primary">{formatDate(alert.vehicleDeviation.deviatedSince)}</dd></div><div><dt className="text-xs text-text-muted">Tolerancia</dt><dd className="mt-1 text-text-primary">{alert.vehicleDeviation.configuredDistanceMeters} m · {Math.floor((alert.vehicleDeviation.durationSeconds || 0) / 60) || 1} min</dd></div><div><dt className="text-xs text-text-muted">Ruta</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.route?.name || 'Sin ruta'}</dd></div></dl>}
    {alert.vehicleDeviation && <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-text-muted">Vehículo</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.name || 'Vehículo'}</dd></div><div><dt className="text-xs text-text-muted">Desviado desde</dt><dd className="mt-1 text-text-primary">{formatDate(alert.vehicleDeviation.deviatedSince)}</dd></div><div><dt className="text-xs text-text-muted">Tolerancia</dt><dd className="mt-1 text-text-primary">{alert.vehicleDeviation.configuredDistanceMeters} m · {Math.floor((alert.vehicleDeviation.durationSeconds || 0) / 60) || 1} min</dd></div><div><dt className="text-xs text-text-muted">Ruta</dt><dd className="mt-1 text-text-primary">{alert.vehicle?.route?.name || 'Sin ruta'}</dd></div></dl>}
    {alert.entityRef && <Button className="mt-5" variant="secondary" size="compact" onClick={() => onOpenEntity?.(alert)}><Eye size={14} /> {alert.entityRef.type === 'vehicle' ? 'Ver vehículo' : 'Ver entidad relacionada'}</Button>}
    {!closed && <div className="mt-6 space-y-3 border-t border-border-subtle pt-4"><label className="block text-xs font-medium uppercase tracking-wider text-text-secondary">Asignar a staff<select value={assignedStaffId} disabled={loading} onChange={(event) => setAssignedStaffId(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Sin asignar</option>{staff.map((member) => <option key={member.id} value={member.id}>{member.full_name} · {member.role || 'staff'}</option>)}</select></label><div className="flex flex-wrap gap-2"><Button variant="secondary" size="compact" disabled={loading} onClick={() => onCommand('ASSIGN', { assignedStaffId })}><UserRound size={14} />Guardar asignación</Button>{alert.status === 'OPEN' && <Button variant="secondary" size="compact" disabled={loading} onClick={() => onCommand('ACKNOWLEDGE')}><Check size={14} />Reconocer</Button>}<Button size="compact" disabled={loading} onClick={() => onCommand('RESOLVE', { resolutionNote })}><CheckCircle2 size={14} />Resolver</Button></div><textarea value={resolutionNote} onChange={(event) => setResolutionNote(event.target.value)} maxLength={1000} rows={3} placeholder="Nota de resolución opcional" className="w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-green" /></div>}
    {closed && alert.resolutionNote && <p className="mt-5 rounded-xl bg-background p-3 text-sm text-text-secondary">Nota: {alert.resolutionNote}</p>}
  </Dialog>;
}

export function AlertCenter({ eventId, summary = {}, refreshKey = 0, onOpenEntity }) {
  const [alerts, setAlerts] = useState([]);
  const [filters, setFilters] = useState({ status: '', severity: '', sourceType: '' });
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [staff, setStaff] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async ({ append = false } = {}) => {
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const params = { limit: 25, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) };
      if (append && cursor) params.cursor = cursor;
      const response = await api.get(`/api/events/${eventId}/operations/alerts`, { params });
      const data = response.data.data || {};
      setAlerts((current) => Array.from(new Map((append ? [...current, ...(data.items || [])] : (data.items || [])).map((item) => [item.id, item])).values()));
      setCursor(data.nextCursor || null);
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos cargar las alertas.'); }
    finally { setLoading(false); setLoadingMore(false); }
  }, [cursor, eventId, filters]);

  useEffect(() => { setAlerts([]); setCursor(null); }, [eventId, filters]);
  useEffect(() => { void load(); }, [eventId, filters, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selected && !staff.length) api.get(`/api/events/${eventId}/staff`).then((response) => setStaff(response.data.data?.staff || [])).catch(() => setStaff([])); }, [eventId, selected, staff.length]);

  const command = async (type, input = {}) => {
    if (!selected) return;
    setActionLoading(true);
    try {
      const endpoint = type === 'ACKNOWLEDGE' ? 'acknowledge' : type === 'RESOLVE' ? 'resolve' : 'assign';
      const response = await api.post(`/api/events/${eventId}/operations/alerts/${selected.id}/${endpoint}`, input);
      const updated = response.data.data.alert;
      setSelected(updated);
      await load();
    } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos actualizar la alerta.'); }
    finally { setActionLoading(false); }
  };

  const criticalOpen = summary.critical || alerts.filter((alert) => alert.status === 'OPEN' && alert.severity === 'CRITICAL').length;
  const filtersLabel = useMemo(() => filters.status === 'RESOLVED' ? 'resueltas' : filters.status === 'ACKNOWLEDGED' ? 'reconocidas' : 'alertas', [filters.status]);
  return <section className="rounded-2xl border border-border bg-surface shadow-sm" aria-label="Centro de alertas"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"><div className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-primary"><ShieldAlert size={17} className="text-brand-primary" />Alertas <Badge variant={criticalOpen ? 'error' : 'default'}>{summary.open ?? alerts.filter((alert) => alert.status === 'OPEN').length} abiertas</Badge><Badge variant="info">{summary.acknowledged || 0} reconocidas</Badge><Badge variant="error">{criticalOpen} críticas</Badge></div><Button variant="ghost" size="compact" onClick={() => load()} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></Button></div><div className="border-b border-border-subtle px-4 py-3"><div className="grid gap-2 sm:grid-cols-3"><select aria-label="Estado de alertas" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} className="h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"><option value="">Todas</option><option value="OPEN">Abiertas</option><option value="ACKNOWLEDGED">Reconocidas</option><option value="RESOLVED">Resueltas</option></select><select aria-label="Severidad de alertas" value={filters.severity} onChange={(event) => setFilters((current) => ({ ...current, severity: event.target.value }))} className="h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"><option value="">Severidad</option><option value="CRITICAL">Críticas</option><option value="WARNING">Advertencias</option><option value="INFO">Informativas</option></select><select aria-label="Origen de alertas" value={filters.sourceType} onChange={(event) => setFilters((current) => ({ ...current, sourceType: event.target.value }))} className="h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"><option value="">Todos los orígenes</option><option value="gps">GPS</option><option value="incident">Incidentes</option><option value="capacity">Capacidad</option><option value="automation">Automations</option><option value="system">Sistema</option></select></div></div><div className="p-4">{loading && !alerts.length ? <div className="space-y-2"><div className="h-16 animate-pulse rounded-xl bg-background" /><div className="h-16 animate-pulse rounded-xl bg-background" /></div> : error && !alerts.length ? <div className="rounded-xl border border-semantic-error/30 bg-semantic-error/5 p-4"><p className="text-sm text-text-secondary">{error}</p><Button className="mt-3" variant="secondary" size="compact" onClick={() => load()}>Reintentar</Button></div> : !alerts.length ? <EmptyState icon={ShieldAlert} title={`No hay ${filtersLabel}`} message="Las alertas operativas reales aparecerán aquí." compact /> : <><div className="space-y-2">{alerts.map((alert) => <button type="button" key={alert.id} onClick={() => setSelected(alert)} className="w-full rounded-xl border border-border-subtle bg-background p-3 text-left hover:border-brand-green"><div className="flex items-start gap-2"><AlertTriangle size={15} className={alert.severity === 'CRITICAL' ? 'text-danger' : alert.severity === 'WARNING' ? 'text-warning' : 'text-text-muted'} /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="truncate text-sm font-semibold text-text-primary">{alert.title}</p><Badge variant={SEVERITY_VARIANTS[alert.severity] || 'default'}>{alert.severity}</Badge></div><p className="mt-1 line-clamp-2 text-xs text-text-secondary">{alert.message}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text-muted"><span>{STATUS_LABELS[alert.status]}</span><span>{SOURCE_LABELS[alert.sourceType] || alert.sourceType}</span><span>{formatRelative(alert.createdAt)}</span>{alert.assignedTo && <span>Asignada a {alert.assignedTo.name}</span>}</div></div></div></button>)}</div>{cursor && <div className="mt-4 flex justify-center"><Button variant="secondary" size="compact" onClick={() => load({ append: true })} disabled={loadingMore}>{loadingMore ? 'Cargando...' : 'Cargar más'}</Button></div>}</>}</div><AlertDetail alert={selected} staff={staff} loading={actionLoading} onClose={() => setSelected(null)} onCommand={command} onOpenEntity={onOpenEntity} /></section>;
}
