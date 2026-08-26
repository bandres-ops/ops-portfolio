import { NavLink } from 'react-router-dom';
import { Activity, AlertTriangle, Flag, LayoutDashboard, Map, Radio, RefreshCw, Route, ShieldAlert, Truck, Users } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

const NAV_ITEMS = [
  { id: 'overview', label: 'Resumen', path: '', icon: LayoutDashboard },
  { id: 'map', label: 'Mapa', path: '/map', icon: Map },
  { id: 'staff', label: 'Staff', path: '/staff', icon: Users },
  { id: 'checkpoints', label: 'Checkpoints', path: '/checkpoints', icon: Flag },
  { id: 'incidents', label: 'Incidentes', path: '/incidents', icon: AlertTriangle },
  { id: 'alerts', label: 'Alertas', path: '/alerts', icon: ShieldAlert },
  { id: 'routes', label: 'Rutas', path: '/routes', icon: Route },
  { id: 'vehicles', label: 'Vehículos', path: '/vehicles', icon: Truck },
  { id: 'activity', label: 'Actividad', path: '/activity', icon: Activity },
];

export function LiveOperationsLayout({ eventId, event, statusLabel, statusVariant, connectionState, lastActivityLabel, formatDate, refreshing, onRefresh, vehiclesLocked, children }) {
  const basePath = `/event/${eventId}/operations`;
  return <div className="min-w-0">
    <header className="border-b border-border-subtle px-4 pb-4 pt-4 sm:px-5 lg:px-6 xl:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">Centro operacional</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-text-primary">Operación en vivo</h1>
          <p className="mt-1 truncate text-sm font-medium text-text-secondary">{event?.name || 'Cargando evento...'}</p>
          {event && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted"><span>{formatDate(event.start_date)}</span><span className="truncate">{event.locationLabel}</span><span>Última actividad: {lastActivityLabel}</span></div>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge variant={statusVariant}>{statusLabel}</Badge>
          <Badge variant={connectionState === 'connected' ? 'success' : 'warning'}><Radio size={12} className="mr-1" />{connectionState === 'connected' ? 'En vivo' : connectionState === 'connecting' ? 'Conectando' : 'Actualización retrasada'}</Badge>
          <Button variant="secondary" size="compact" onClick={onRefresh} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Actualizar</Button>
        </div>
      </div>
    </header>

    <nav className="border-b border-border-subtle bg-surface/60 px-2 sm:px-4 lg:px-6" aria-label="Secciones de Operación en vivo">
      <div className="flex max-w-full gap-1 overflow-x-auto py-2 custom-scrollbar">
        {NAV_ITEMS.map(({ id, label, path, icon: Icon }) => <NavLink key={id} to={`${basePath}${path}`} end={id === 'overview'} className={({ isActive }) => `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${isActive ? 'bg-brand-primary/10 text-brand-primary' : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'}`}><Icon size={14} /><span>{label}</span>{id === 'vehicles' && vehiclesLocked && <span className="rounded border border-brand-primary/30 px-1 py-0.5 text-[8px] font-bold tracking-wider text-brand-primary">ENTERPRISE</span>}</NavLink>)}
      </div>
    </nav>

    <div className="min-w-0 px-4 py-4 sm:px-5 lg:px-6 xl:px-8">{children}</div>
  </div>;
}
