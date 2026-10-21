import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, RefreshCw, Users } from 'lucide-react';
import api from '../../services/api';
import { buildLatestLocations, buildViewLocations, LOCATION_STATUS_LABELS } from '../../utils/mapUtils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ROLE_OPTIONS } from '../staff/staffConstants';
import { formatOperationalAge, formatOperationalTimestamp } from '../../utils/operationalFreshness';

export function OperationsStaffView({ eventId, refreshKey = 0, routes = [] }) {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/locations`);
      setLocations(buildLatestLocations(response.data.data?.locations || []));
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar el estado del staff.');
    } finally { setLoading(false); }
  }, [eventId]);

  useEffect(() => { void load(); }, [load, refreshKey]);
  const staff = useMemo(() => buildViewLocations(locations, Date.now()), [locations]);
  const routeNames = (staffId) => routes.filter((route) => (route.assignedStaff || route.assigned_staff || []).some((member) => String(member.id || member.staff_id) === String(staffId))).map((route) => route.name);

  return <section className="overflow-hidden rounded-2xl border border-border bg-surface" aria-labelledby="operations-staff-title">
    <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"><div><h2 id="operations-staff-title" className="text-base font-bold text-text-primary">Staff operacional</h2><p className="mt-0.5 text-xs text-text-secondary">Funciones, señal y última ubicación compartida.</p></div><Button variant="ghost" size="compact" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></Button></div>
    {error ? <div className="p-4 text-sm text-danger">{error}</div> : loading && !staff.length ? <div className="p-6 text-center text-sm text-text-muted">Cargando staff...</div> : !staff.length ? <EmptyState icon={Users} title="Sin staff operativo" message="El staff activo del evento aparecerá aquí." compact /> : <div className="divide-y divide-border-subtle">{staff.map((member) => {
      const hasPosition = member.latitude != null && member.longitude != null;
      const assignedRoutes = routeNames(member.staff_id);
      return <div key={member.staff_id} className="grid min-w-0 gap-3 px-4 py-3 hover:bg-surface-hover md:grid-cols-[minmax(180px,1.4fr)_minmax(100px,.7fr)_minmax(120px,.8fr)_minmax(180px,1fr)_auto] md:items-center">
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{member.full_name || 'Staff'}</p><p className="truncate text-[11px] text-text-muted">{ROLE_OPTIONS.find((item) => item.value === member.role)?.label || 'Staff'}</p></div>
        <div><p className="text-[10px] uppercase tracking-wider text-text-muted">Señal</p><Badge variant={member.location_status === 'active' ? 'success' : member.location_status === 'stale' ? 'warning' : 'default'}>{member.location_status === 'active' ? 'Con señal' : member.location_status === 'stale' ? 'Señal desactualizada' : 'Sin señal'}</Badge></div>
        <div><p className="text-[10px] uppercase tracking-wider text-text-muted">GPS</p><p className={`text-xs font-semibold ${member.location_status === 'active' ? 'text-success' : member.location_status === 'stale' ? 'text-warning' : 'text-text-muted'}`}>{LOCATION_STATUS_LABELS[member.location_status] || 'Sin posición'}</p></div>
        <div className="min-w-0"><p className="text-[10px] uppercase tracking-wider text-text-muted">Ruta / ubicación</p><p className="truncate text-xs text-text-secondary">{assignedRoutes.length ? assignedRoutes.join(', ') : 'Sin ruta directa'}</p><p className="truncate text-[11px] text-text-muted" title={hasPosition ? formatOperationalTimestamp(member.timestamp || member.last_seen_at) : undefined}>{hasPosition ? `${member.location_status === 'active' ? 'Ubicación reciente' : 'Última ubicación conocida'} · ${formatOperationalAge(member.timestamp || member.last_seen_at)}` : 'Sin ubicación compartida'}</p></div>
        <Button variant="secondary" size="compact" disabled={!hasPosition} onClick={() => navigate(`/event/${eventId}/operations/map?staff=${member.staff_id}`)}><MapPin size={13} /> Ver en mapa</Button>
      </div>;
    })}</div>}
  </section>;
}
