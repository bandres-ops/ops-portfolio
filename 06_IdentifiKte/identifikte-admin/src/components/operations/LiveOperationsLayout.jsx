import { NavLink } from 'react-router-dom';
import { Activity, AlertTriangle, BarChart3, Bell, Map, RefreshCw, Truck, Users } from 'lucide-react';
import { Button } from '../ui/Button';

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

export function LiveOperationsLayout({ eventId, connectionState, refreshing, onRefresh, immersive = false, navigationOnly = false, children }) {
  const basePath = `/event/${eventId}/operations`;
  const connectionLabel = connectionState === 'connected' ? 'Conexión al servidor: activa' : connectionState === 'connecting' ? 'Conectando al servidor' : 'Conexión al servidor: interrumpida';
  const hasControls = Boolean(connectionState || onRefresh);
  return <div className="min-w-0">
    <nav className="flex items-stretch border-b border-border-subtle bg-surface/40 px-2 sm:px-4 lg:px-6" aria-label="Secciones de Operación en vivo">
      <div className="flex min-w-0 flex-1 overflow-x-auto custom-scrollbar">
        <div className="flex min-w-max">
          {NAV_ITEMS.map(({ id, label, path, icon: Icon, enterprise }) => <NavLink key={id} to={`${basePath}${path}`} end={id === 'overview'} className={({ isActive }) => `flex min-h-12 shrink-0 items-center justify-center gap-2 border-b-2 px-3 text-sm font-semibold transition sm:px-4 ${isActive ? 'border-brand-primary bg-brand-primary/5 text-brand-primary' : 'border-transparent text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}><Icon size={16} /><span>{label}</span>{enterprise && <span className="rounded border border-brand-primary/30 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-brand-primary">ENTERPRISE</span>}</NavLink>)}
        </div>
      </div>
      {hasControls && <div className="flex shrink-0 items-center gap-2 pl-2">
        {connectionState && <span className="flex items-center" title={connectionLabel} aria-label={connectionLabel}><span className={`h-2.5 w-2.5 rounded-full ${connectionState === 'connected' ? 'bg-success' : 'bg-warning'}`} /></span>}
        {onRefresh && <Button variant="secondary" size="compact" onClick={onRefresh} disabled={refreshing} aria-label="Actualizar operación"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /></Button>}
      </div>}
    </nav>

    <div className={immersive || navigationOnly ? 'min-w-0' : 'min-w-0 px-4 py-4 sm:px-6 lg:px-8 xl:px-10'}>{children}</div>
  </div>;
}
