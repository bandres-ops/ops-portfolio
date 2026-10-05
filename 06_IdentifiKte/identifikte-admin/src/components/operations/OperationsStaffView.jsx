import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, RefreshCw, Users } from 'lucide-react';
import api from '../../services/api';
import { buildLatestLocations, buildViewLocations, LOCATION_STATUS_LABELS } from '../../utils/mapUtils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';

const relativeTime = (value) => {
  if (!value) return 'Nunca';
  const minutes = Math.floor(Math.max(0, Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  return `Hace ${Math.floor(minutes / 60)} h`;
};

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
    <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"><div><h2 id="operations-staff-title" className="text-base font-bold text-text-primary">Staff operacional</h2><p className="mt-0.5 text-xs text-text-secondary">Presence y salud GPS del staff asignado al evento.</p></div><Button variant="ghost" size="compact" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></Button></div>
    {error ? <div className="p-4 text-sm text-danger">{error}</div> : loading && !staff.length ? <div className="p-6 text-center text-sm text-text-muted">Cargando staff...</div> : !staff.length ? <EmptyState icon={Users} title="Sin staff operativo" message="El staff activo del evento aparecerá aquí." compact /> : <div className="divide-y divide-border-subtle">{staff.map((member) => {
      const hasPosition = member.latitude != null && member.longitude != null;
      const assignedRoutes = routeNames(member.staff_id);
      return <div key={member.staff_id} className="grid min-w-0 gap-3 px-4 py-3 hover:bg-surface-hover md:grid-cols-[minmax(180px,1.4fr)_minmax(100px,.7fr)_minmax(120px,.8fr)_minmax(180px,1fr)_auto] md:items-center">
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{member.full_name || 'Staff'}</p><p className="truncate text-[11px] text-text-muted">{member.role || 'Staff'}</p></div>
        <div><p className="text-[10px] uppercase tracking-wider text-text-muted">Presencia</p><Badge variant={member.presence_status === 'ONLINE' ? 'success' : 'default'}>{member.presence_status === 'NEVER_SEEN' ? 'Nunca conectado' : member.presence_status || 'No disponible'}</Badge></div>
        <div><p className="text-[10px] uppercase tracking-wider text-text-muted">GPS</p><p className={`text-xs font-semibold ${member.location_status === 'active' ? 'text-success' : member.location_status === 'stale' ? 'text-warning' : 'text-text-muted'}`}>{LOCATION_STATUS_LABELS[member.location_status] || 'Sin posición'}</p></div>
        <div className="min-w-0"><p className="text-[10px] uppercase tracking-wider text-text-muted">Asignación / última señal</p><p className="truncate text-xs text-text-secondary">{assignedRoutes.length ? assignedRoutes.join(', ') : 'Sin ruta directa'} · {relativeTime(member.last_seen_at)}</p></div>
        <Button variant="secondary" size="compact" disabled={!hasPosition} onClick={() => navigate(`/event/${eventId}/operations/map?staff=${member.staff_id}`)}><MapPin size={13} /> Ver en mapa</Button>
      </div>;
    })}</div>}
  </section>;
}
