import { NavLink, useLocation } from 'react-router-dom';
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
  canUseCashless,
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
    show: (user) => canUseCashless(user),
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
  const [isCollapsed, setIsCollapsed] = useState(false);
  const location = useLocation();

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

      <aside className={`fixed md:relative inset-y-0 right-0 md:right-auto md:left-0 z-[70] transform ${isMobileOpen ? 'translate-x-0' : 'translate-x-full'} md:translate-x-0 transition-all duration-300 flex flex-col ${isCollapsed ? 'w-20' : 'w-64'} h-[100dvh] md:h-full bg-brand-black border-l md:border-l-0 md:border-r border-surface-elevated/10 shadow-2xl md:shadow-none ${className}`}>
        {/* Mobile Close Button */}
        <button
          onClick={() => setIsMobileOpen(false)}
          className="md:hidden absolute top-4 right-4 p-2 text-text-tertiary hover:text-white rounded-full hover:bg-white/10"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      <div className={`p-6 pb-2 flex items-center ${isCollapsed ? 'justify-center px-0' : 'justify-between'}`}>
        <h1 className={`text-xl font-bold text-white tracking-tight flex items-center gap-2.5 ${isCollapsed ? 'hidden' : 'block'}`}>
          <img src={logo} alt="IdentifiKte logo" className="w-8 h-8" />
          IdentifiKte
        </h1>
        {isCollapsed && <img src={logo} alt="IdentifiKte logo" className="w-8 h-8" />}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hidden md:flex p-1.5 text-text-tertiary hover:text-white hover:bg-white/10 rounded-md transition-colors"
          title={isCollapsed ? "Expandir menú" : "Contraer menú"}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`transform transition-transform duration-300 ${isCollapsed ? 'rotate-180' : ''}`}>
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
      </div>

      <div className={`px-6 py-4 mb-2 flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3'}`}>
        {branding?.logo_url && !imgError ? (
          <img src={branding.logo_url} alt="Workspace Logo" className="w-10 h-10 rounded-full object-cover border border-white/10 bg-brand-black" onError={() => setImgError(true)} />
        ) : (
          <div className="w-10 h-10 rounded-full bg-brand-green text-brand-black-deep flex items-center justify-center font-bold text-lg shrink-0">
            {user?.fullName?.[0] || 'U'}
          </div>
        )}
        {!isCollapsed && (
          <div className="overflow-hidden">
            <div className="font-semibold text-white text-sm truncate">{user?.fullName || 'Usuario'}</div>
            <div className="text-xs text-text-tertiary capitalize truncate">{user?.role}</div>
          </div>
        )}
      </div>

      <nav className={`flex-1 space-y-2 overflow-y-auto outline-none ${isCollapsed ? 'px-2' : 'px-4'}`}>
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            title={isCollapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 outline-none ${
                isActive 
                  ? 'bg-brand-dark-green text-white border-l-[3px] border-brand-green pl-[9px] pr-3' 
                  : 'text-text-secondary hover:text-white hover:bg-white/5 border-l-[3px] border-transparent pl-[9px] pr-3'
              } ${isCollapsed ? 'justify-center pl-0 pr-0 border-none' : ''}`
            }
          >
            <Icon className={`w-[22px] h-[22px] shrink-0 ${isCollapsed ? (location.pathname === to ? 'text-brand-green' : '') : ''}`} aria-hidden="true" />
            {!isCollapsed && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className={`p-4 border-t border-border-subtle ${isCollapsed ? 'flex justify-center' : ''}`}>
        <button 
          onClick={handleLogout}
          title={isCollapsed ? "Cerrar sesión" : undefined}
          className={`flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-text-secondary hover:text-semantic-error hover:bg-semantic-error/10 transition-colors duration-fast ${isCollapsed ? 'w-auto' : 'w-full'}`}
        >
          <LogOut size={16} />
          {!isCollapsed && <span>Cerrar sesión</span>}
        </button>
      </div>
    </aside>
    </>
  );
};

