import { NavLink, useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  LogOut,
  Zap,
  SlidersHorizontal,
  QrCode,
  History,
  UserCog,
} from 'lucide-react';
import {
  canAccessScanner,
  canUseEventSection,
} from '../utils/access';
import './Sidebar.css';

const superadminNav = [
  { to: '/superadmin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/superadmin/users', label: 'Administradores', icon: UserCog },
  { to: '/superadmin/reports', label: 'Reportes', icon: BarChart3 },
  { to: '/superadmin/audit', label: 'Auditoría', icon: History },
];

const eventNavTemplate = [
  {
    to: (eventId) => `/event/${eventId}/scanner`,
    label: 'Scanner',
    icon: QrCode,
    show: (user) => canAccessScanner(user),
  },
  {
    to: (eventId) => `/event/${eventId}`,
    label: 'Inscripciones',
    icon: Users,
    show: (user) => canUseEventSection(user, 'registrations.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/reports`,
    label: 'Reportes',
    icon: BarChart3,
    show: (user) => canUseEventSection(user, 'event.stats.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/staff`,
    label: 'Staff',
    icon: Zap,
    show: (user) => canUseEventSection(user, 'staff.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/forms`,
    label: 'Formulario',
    icon: SlidersHorizontal,
    show: (user) => canUseEventSection(user, 'event.form.manage'),
  },
  {
    to: (eventId) => `/event/${eventId}/map`,
    label: 'Mapa en vivo',
    icon: LayoutDashboard,
    show: (user) => canUseEventSection(user, 'location.read'),
  },
];

export default function Sidebar({ eventId }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const nav = useMemo(() => {
    if (eventId) {
      const links = eventNavTemplate
        .filter((item) => item.show(user))
        .map((item) => ({
          to: item.to(eventId),
          label: item.label,
          icon: item.icon,
        }));
      
      if (user?.accessScope === 'superadmin' || user?.accessScope === 'admin') {
        links.unshift({
          to: '/dashboard',
          label: 'Volver al Dashboard',
          icon: LayoutDashboard,
        });
      }
      return links;
    }

    if (user?.accessScope === 'superadmin' || user?.accessScope === 'admin') {
      return superadminNav.filter(item => {
        if (user.accessScope === 'admin') {
          return item.to === '/superadmin' || item.to === '/superadmin/reports'; 
          // Note: we will change /superadmin to /dashboard below
        }
        return true;
      }).map(item => {
        if (item.to === '/superadmin') return { ...item, to: '/dashboard' };
        return item;
      });
    }

    const nextEventId = user?.eventId;
    return eventNavTemplate
      .filter((item) => item.show(user))
      .map((item) => ({
        to: item.to(nextEventId),
        label: item.label,
        icon: item.icon,
      }));
  }, [eventId, user]);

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
        <span>Cerrar sesion</span>
      </button>
    </aside>
  );
}
