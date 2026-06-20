import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LayoutDashboard, CalendarDays, Users, BarChart3, LogOut, Zap, SlidersHorizontal, QrCode, History } from 'lucide-react';
import './Sidebar.css';

const superadminNav = [
  { to: '/superadmin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/superadmin/events', label: 'Eventos', icon: CalendarDays },
  { to: '/superadmin/users', label: 'Usuarios', icon: Users },
  { to: '/superadmin/reports', label: 'Reportes', icon: BarChart3 },
  { to: '/superadmin/audit', label: 'Auditoría', icon: History },
];

export default function Sidebar({ eventId }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isSuperadmin = user?.role === 'superadmin';

  const eventNav = [
    ...(user?.role === 'staff' ? [{ to: `/event/${eventId}/scanner`, label: 'Scanner', icon: QrCode }] : []),
    { to: `/event/${eventId}`, label: 'Inscripciones', icon: Users },
    ...(user?.role === 'staff' ? [] : [{ to: `/event/${eventId}/forms`, label: 'Formulario', icon: SlidersHorizontal }]),
    { to: `/event/${eventId}/staff`, label: 'Staff', icon: Zap },
    ...(user?.role === 'staff' ? [] : [{ to: `/event/${eventId}/map`, label: 'Mapa en vivo', icon: LayoutDashboard }]),
    { to: `/event/${eventId}/reports`, label: 'Reportes', icon: BarChart3 },
  ];

  const nav = isSuperadmin ? superadminNav : eventNav;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="sidebar-logo-k">K</span>
        <span>IdentifiKte</span>
      </div>

      <div className="sidebar-user">
        <div className="sidebar-avatar">{user?.fullName?.[0] || 'U'}</div>
        <div>
          <div className="sidebar-user-name">{user?.fullName || 'Usuario'}</div>
          <div className="sidebar-user-role">{user?.role}</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <button className="sidebar-logout" onClick={handleLogout}>
        <LogOut size={16} />
        <span>Cerrar sesión</span>
      </button>
    </aside>
  );
}
