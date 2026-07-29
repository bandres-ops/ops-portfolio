import { NavLink } from 'react-router-dom';
import { useMemo, useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import logo from '../../assets/logo.svg';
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
  Settings,
  Calendar,
  Store,
} from 'lucide-react';
import {
  canAccessScanner,
  canUseEventSection,
} from '../../utils/access';

const superadminNav = [
  { to: '/superadmin/saas', label: 'Panel SaaS', icon: LayoutDashboard },
  { to: '/dashboard', label: 'Todos los Eventos', icon: Calendar },
  { to: '/superadmin/users', label: 'Administradores', icon: UserCog },
  { to: '/superadmin/reports', label: 'Reportes', icon: BarChart3 },
  { to: '/superadmin/audit', label: 'Auditoría', icon: History },
  { to: '/superadmin/configuration', label: 'Configuración', icon: Settings },
];
// Cache bust 2

const eventNavTemplate = [
  {
    to: (eventId) => `/event/${eventId}/scanner`,
    label: 'Scanner',
    icon: QrCode,
    show: (user) => canAccessScanner(user),
  },
  {
    to: (eventId) => `/event/${eventId}/audit`,
    label: 'Auditoría',
    icon: History,
    show: (user) => canUseEventSection(user, 'staff.read'),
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
    to: (eventId) => `/event/${eventId}/cashless`,
    label: 'Comercios (Cashless)',
    icon: Store,
    show: (user) => canUseEventSection(user, 'event.form.manage'),
  },
  {
    to: (eventId) => `/event/${eventId}/map`,
    label: 'Mapa en vivo',
    icon: LayoutDashboard,
    show: (user) => canUseEventSection(user, 'location.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/settings`,
    label: 'Configuración',
    icon: Settings,
    show: (user) => user?.accessScope === 'admin' || user?.accessScope === 'superadmin' || user?.accessScope === 'owner',
  },
];

export const Sidebar = ({ eventId, className = '' }) => {
  const { user, logout } = useAuth();
  const [branding, setBranding] = useState(null);
  const [imgError, setImgError] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  useEffect(() => {
    if (user?.accessScope === 'admin') {
      api.get('/api/organization/branding')
         .then(res => setBranding(res.data.data?.branding))
         .catch(() => {});
    }
  }, [user?.accessScope]);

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

    if (user?.accessScope === 'superadmin') {
      return superadminNav;
    }

    if (user?.accessScope === 'admin') {
      return [
        { to: '/dashboard', label: 'Mis Eventos', icon: LayoutDashboard },
        { to: '/reports', label: 'Reportes', icon: BarChart3 },
        { to: '/settings/billing', label: 'Workspace', icon: Settings }
      ];
    }

    const nextEventId = user?.eventId;
    if (nextEventId) {
      return eventNavTemplate
        .filter((item) => item.show(user))
        .map((item) => ({
          to: item.to(nextEventId),
          label: item.label,
          icon: item.icon,
        }));
    }
    
    return [];
  }, [eventId, user]);

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  return (
    <>
      {/* Mobile Toggle Button */}
      <button
        onClick={() => setIsMobileOpen(true)}
        className="md:hidden fixed top-3 right-3 z-[60] p-2 bg-surface-base border border-border-default text-text-primary rounded-md shadow-sm"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
      </button>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div 
          className="md:hidden fixed inset-0 bg-black/60 z-[65] backdrop-blur-sm"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside className={`fixed md:relative inset-y-0 right-0 md:right-auto md:left-0 z-[70] transform ${isMobileOpen ? 'translate-x-0' : 'translate-x-full'} md:translate-x-0 transition-transform duration-300 flex flex-col w-64 h-[100dvh] md:h-full bg-surface-base border-l md:border-l-0 md:border-r border-border-default shadow-2xl md:shadow-none ${className}`}>
        {/* Mobile Close Button */}
        <button
          onClick={() => setIsMobileOpen(false)}
          className="md:hidden absolute top-4 right-4 p-2 text-text-secondary hover:text-text-primary rounded-full hover:bg-surface-overlay"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      <div className="p-6 pb-2">
        <h1 className="text-xl font-bold text-text-primary tracking-tight flex items-center gap-2.5">
          <img src={logo} alt="IdentifiKte logo" className="w-8 h-8" />
          IdentifiKte
        </h1>
      </div>

      <div className="px-6 py-4 mb-2 flex items-center gap-3">
        {branding?.logo_url && !imgError ? (
          <img src={branding.logo_url} alt="Workspace Logo" className="w-10 h-10 rounded-full object-cover border border-border-default bg-surface-base" onError={() => setImgError(true)} />
        ) : (
          <div className="w-10 h-10 rounded-full bg-brand-primary text-text-inverse flex items-center justify-center font-bold text-lg shrink-0">
            {user?.fullName?.[0] || 'U'}
          </div>
        )}
        <div className="overflow-hidden">
          <div className="font-semibold text-text-primary text-sm truncate">{user?.fullName || 'Usuario'}</div>
          <div className="text-xs text-text-secondary capitalize truncate">{user?.role}</div>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-1 overflow-y-auto outline-none">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-fast ease-standard outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base ${
                isActive 
                  ? 'bg-surface-elevated text-brand-primary shadow-sm' 
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay'
              }`
            }
          >
            <Icon className="w-5 h-5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-border-subtle">
        <button 
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-text-secondary hover:text-semantic-error hover:bg-semantic-error/10 transition-colors duration-fast"
        >
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
    </>
  );
};
