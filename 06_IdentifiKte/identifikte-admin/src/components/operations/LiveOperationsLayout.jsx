import { NavLink } from 'react-router-dom';
import { Activity, AlertTriangle, BarChart3, Bell, Map, Radio, RefreshCw, Truck, Users } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { eventContextStatusLabel } from '../layout/navigation';
import { isOperationalDataStale } from '../../utils/operationalFreshness';
import { getEventTemporalStatusLabel } from '../../utils/eventCompletion';

const NAV_ITEMS = [
  { id: 'overview', label: 'Resumen', path: '', icon: BarChart3 },
  { id: 'map', label: 'Mapa', path: '/map', icon: Map },
  { id: 'attendance', label: 'Puntos y asistencia', path: '/attendance', icon: Users },
  { id: 'incidents', label: 'Incidentes', path: '/incidents', icon: AlertTriangle },
  { id: 'staff', label: 'Equipo', path: '/staff', icon: Users },
  { id: 'activity', label: 'Actividad', path: '/activity', icon: Activity },
  { id: 'alerts', label: 'Alertas', path: '/alerts', icon: Bell },
  { id: 'routes', label: 'Logística', path: '/routes', icon: Truck, enterprise: true },
];

export function LiveOperationsLayout({ eventId, event, connectionState, lastActivityLabel, lastActivityAt, formatDate, refreshing, onRefresh, immersive = false, navigationOnly = false, children }) {
  const basePath = `/event/${eventId}/operations`;
  const eventStatus = event ? eventContextStatusLabel(event.status) : '';
  const connectionLabel = connectionState === 'connected' ? 'Conexión al servidor: activa' : connectionState === 'connecting' ? 'Conectando al servidor' : 'Conexión al servidor: interrumpida';
  const temporalStatus = getEventTemporalStatusLabel(event);
  const activityIsStale = isOperationalDataStale(lastActivityAt);
  return <div className="min-w-0">
    {!navigationOnly && (immersive ? <header className="border-b border-border-subtle bg-[radial-gradient(circle_at_62%_-80%,rgba(0,232,135,.09),transparent_38%)] px-5 py-4 sm:px-6 lg:px-8 xl:px-10">
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.16em] text-text-muted">CENTRO OPERACIONAL</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-3"><h1 className="text-3xl font-black tracking-tight text-text-primary">Operación en vivo</h1>{eventStatus && <Badge variant="default">{eventStatus}</Badge>}{temporalStatus && <Badge variant={temporalStatus === 'Finalizado por fecha' ? 'warning' : 'default'}>{temporalStatus}</Badge>}<Badge variant={connectionState === 'connected' ? 'success' : 'warning'}><Radio size={12} className="mr-1" />{connectionLabel}</Badge></div>
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-secondary"><span className="truncate font-semibold text-text-primary">{event?.name || 'Cargando evento...'}</span>{event && <><span className="text-border">|</span><span>{formatDate(event.start_date)}</span><span className="text-border">|</span><span className="truncate">{event.locationLabel}</span></>}</div>
        </div>
        <div className="flex shrink-0 items-center gap-3"><p className={`hidden text-xs sm:block ${activityIsStale ? 'text-warning' : 'text-text-muted'}`} title={lastActivityAt ? new Date(lastActivityAt).toLocaleString('es-AR') : undefined}>{activityIsStale && lastActivityAt ? 'Sin actividad reciente · ' : 'Última actividad · '}{lastActivityLabel}</p><Button variant="secondary" size="compact" onClick={onRefresh} disabled={refreshing} aria-label="Actualizar operación"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /></Button></div>
      </div>
    </header> : <header className="border-b border-border-subtle px-5 pb-5 pt-5 sm:px-6 lg:px-8 xl:px-10">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between"><div className="min-w-0"><p className="text-[11px] font-bold tracking-[0.12em] text-text-muted">CENTRO OPERACIONAL</p><h1 className="mt-1 text-3xl font-black tracking-tight text-text-primary sm:text-4xl">Operación en vivo</h1><p className="mt-1 truncate text-base font-semibold text-text-primary">{event?.name || 'Cargando evento...'}</p>{event && <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary"><span>{formatDate(event.start_date)}</span><span className="truncate">{event.locationLabel}</span></div>}</div><div className="flex shrink-0 flex-wrap items-center gap-3"><div className="text-right">{eventStatus && <Badge variant="default">{eventStatus}</Badge>}{temporalStatus && <Badge variant={temporalStatus === 'Finalizado por fecha' ? 'warning' : 'default'}>{temporalStatus}</Badge>}<Badge variant={connectionState === 'connected' ? 'success' : 'warning'}><Radio size={12} className="mr-1" />{connectionLabel}</Badge><p className={`mt-1.5 text-xs ${activityIsStale ? 'text-warning' : 'text-text-muted'}`} title={lastActivityAt ? new Date(lastActivityAt).toLocaleString('es-AR') : undefined}>{activityIsStale && lastActivityAt ? 'Sin actividad reciente · ' : 'Última actividad · '}{lastActivityLabel}</p></div><Button variant="secondary" size="compact" onClick={onRefresh} disabled={refreshing} aria-label="Actualizar operación"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /></Button></div></div>
    </header>)}

    {!immersive && <nav className="overflow-x-auto border-b border-border-subtle bg-surface/40 px-2 custom-scrollbar sm:px-4 lg:px-6" aria-label="Secciones de Operación en vivo">
      <div className="flex min-w-max">
        {NAV_ITEMS.map(({ id, label, path, icon: Icon, enterprise }) => <NavLink key={id} to={`${basePath}${path}`} end={id === 'overview'} className={({ isActive }) => `flex min-h-14 shrink-0 items-center justify-center gap-2 border-b-2 px-3 text-sm font-semibold transition sm:px-4 ${isActive ? 'border-brand-primary bg-brand-primary/5 text-brand-primary' : 'border-transparent text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}><Icon size={17} /><span>{label}</span>{enterprise && <span className="rounded border border-brand-primary/30 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-brand-primary">ENTERPRISE</span>}</NavLink>)}
      </div>
    </nav>}

    <div className={navigationOnly ? 'min-w-0' : immersive ? 'min-w-0' : 'min-w-0 px-4 py-5 sm:px-6 lg:px-8 xl:px-10'}>{children}</div>
  </div>;
}
