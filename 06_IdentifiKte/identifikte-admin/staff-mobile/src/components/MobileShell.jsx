import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, QrCode, Search, Map, Battery, BatteryCharging, Wifi, WifiOff, Navigation, History, SignalHigh, AlertTriangle, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationReporter } from '../context/LocationContext';
import { useTelemetry } from '../hooks/useTelemetry';
import logo from '../assets/logo.svg';
import { hasEffectivePermission } from '../services/permissions';
import { useNotifications } from '../context/NotificationContext';

export function MobileShell({ eventName, children, eventId }) {
  const { user, logout } = useAuth();
  const location = useLocationReporter();
  const navigate = useNavigate();
  const { isOnline, batteryLevel, isCharging, gpsStatus } = useTelemetry();
  const { unreadCount } = useNotifications() || {};

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="mobile-shell">
      <div className="telemetry-bar">
        <div className="telemetry-item">
          {gpsStatus === 'active' ? <Navigation size={12} className="text-success" /> : <Navigation size={12} className="text-danger" />}
          <span>GPS</span>
        </div>
        <div className="telemetry-item">
          {isOnline ? <Wifi size={12} className="text-success" /> : <WifiOff size={12} className="text-danger" />}
          <span>{isOnline ? 'Online' : 'Offline'}</span>
        </div>
        {batteryLevel !== null && (
          <div className="telemetry-item">
            {isCharging ? <BatteryCharging size={12} className="text-success" /> : <Battery size={12} className={batteryLevel < 20 ? 'text-danger' : 'text-success'} />}
            <span>{batteryLevel}%</span>
          </div>
        )}
      </div>

      {!isOnline && (
        <div style={{ backgroundColor: 'var(--danger, #ef4444)', color: 'white', padding: '12px 16px', textAlign: 'center', fontWeight: '600', fontSize: '14px', position: 'relative', zIndex: 100 }}>
          <WifiOff size={16} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: '6px' }} />
          Sin conexión a Internet. Las funciones están limitadas.
        </div>
      )}

      <header className="mobile-topbar">
        <div className="flex items-center gap-2">
          <img src={logo} alt="IdentifiKte Logo" className="w-8 h-8 drop-shadow-md" />
          <div>
            <div className="topbar-kicker">Staff</div>
            <h1>{eventName || 'Evento'}</h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button type="button" className="notification-bell-mobile" onClick={() => navigate('/notifications')} aria-label={`Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`}><Bell size={19} />{unreadCount > 0 && <span>{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
          <div className={`status-pill ${location?.connected ? 'online' : 'offline'}`}>
          <SignalHigh size={13} />
          {location?.connected ? 'En linea' : 'Desconectado'}
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', background: 'var(--surface-glass-dark)', margin: '16px', borderRadius: '16px', border: '1px solid var(--border)' }}>
        <div style={{ flex: 1 }} onClick={() => navigate('/profile')}>
          <strong style={{ display: 'block', fontSize: '18px', marginBottom: '4px' }}>{user?.fullName || 'Staff'}</strong>
          <span style={{ color: 'var(--text-soft)' }}>{user?.email || 'Sin email'}</span>
        </div>
        <button type="button" className="ghost-icon-btn" onClick={handleLogout} aria-label="Cerrar sesion" style={{ padding: '12px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', borderRadius: '12px' }}>
          <LogOut size={20} />
        </button>
      </div>

      <main className="mobile-content" style={{ paddingBottom: '90px' }}>{children}</main>

      <nav className="bottom-nav">
        <NavLink to={`/event/${eventId}/scanner`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <QrCode size={22} />
          <span>Scanner</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/search`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Search size={22} />
          <span>Buscar</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/history`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <History size={22} />
          <span>Historial</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/map`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Map size={22} />
          <span>Mapa</span>
        </NavLink>
        {(hasEffectivePermission(user?.permissions, 'incident.view') || hasEffectivePermission(user?.permissions, 'incident.create')) && <NavLink to={`/event/${eventId}/incidents`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <AlertTriangle size={22} />
          <span>Incidentes</span>
        </NavLink>}
      </nav>
    </div>
  );
}
