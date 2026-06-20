import { NavLink, useNavigate } from 'react-router-dom';
import { Bell, LogOut, QrCode, Search, MapPinned, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationReporter } from '../context/LocationContext';

export function MobileShell({ eventName, children, eventId }) {
  const { user, logout } = useAuth();
  const location = useLocationReporter();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="mobile-shell">
      <header className="mobile-topbar">
        <div>
          <div className="topbar-kicker">IdentifiKte Staff</div>
          <h1>{eventName || 'Evento'}</h1>
        </div>

        <div className={`status-pill ${location?.connected ? 'online' : 'offline'}`}>
          <Bell size={13} />
          {location?.connected ? 'En linea' : 'Offline'}
        </div>
      </header>

      <div className="mobile-user-card">
        <div>
          <strong>{user?.fullName || 'Staff'}</strong>
          <span>{user?.email || 'Sin email'}</span>
        </div>
        <button type="button" className="ghost-icon-btn" onClick={handleLogout} aria-label="Cerrar sesion">
          <LogOut size={16} />
        </button>
      </div>

      <main className="mobile-content">{children}</main>

      <nav className="bottom-nav">
        <NavLink to={`/event/${eventId}`} end className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <LayoutDashboard size={18} />
          <span>Inicio</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/scanner`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <QrCode size={18} />
          <span>Scanner</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/search`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Search size={18} />
          <span>Buscar</span>
        </NavLink>
        <NavLink to={`/event/${eventId}/location`} className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}>
          <MapPinned size={18} />
          <span>GPS</span>
        </NavLink>
      </nav>
    </div>
  );
}
