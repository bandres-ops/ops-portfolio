import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMemo, useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../context/OnboardingContext';
import { GuideModal } from '../ui/GuideModal';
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
  Building2,
  Store,
  ChevronLeft,
  BookOpen,
  Rocket,
  Shield,
  Workflow,
  RadioTower,
  Bell,
} from 'lucide-react';
import {
  canAccessScanner,
  canUseEventSection,
  canUseCashless,
} from '../../utils/access';
import { useNotifications } from '../../context/NotificationContext';

const superadminNav = [
  { to: '/superadmin/saas', label: 'Panel SaaS', icon: LayoutDashboard },
  { to: '/superadmin/saas#organizations', label: 'Organizaciones', icon: Building2 },
  { to: '/superadmin/events', label: 'Todos los eventos', icon: Calendar },
  { to: '/superadmin/users', label: 'Administradores', icon: UserCog },
  { to: '/superadmin/reports', label: 'Reportes', icon: BarChart3 },
  { to: '/superadmin/audit', label: 'Auditoría', icon: History },
  { to: '/superadmin/configuration', label: 'Configuración', icon: Settings },
];

const saasOwnerNav = [
  { to: '/superadmin/configuration', label: 'ConfiguraciÃ³n', icon: Settings },
];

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
    show: (user) => canUseEventSection(user, 'audit.read'),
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
    to: (eventId) => `/event/${eventId}/automations`,
    label: 'Automatizaciones',
    icon: Workflow,
    show: (user) => ['admin', 'owner', 'superadmin'].includes(user?.accessScope),
  },
  {
    to: (eventId) => `/event/${eventId}/cashless`,
    label: 'Comercios',
    icon: Store,
    show: (user) => canUseCashless(user),
  },
  {
    to: (eventId) => `/event/${eventId}/operations`,
    label: 'Operación en vivo',
    icon: RadioTower,
    premium: true,
    show: (user) => ['admin', 'owner', 'superadmin'].includes(user?.accessScope) || canUseEventSection(user, 'location.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/settings`,
    label: 'Configuración',
    icon: Settings,
    show: (user) => user?.accessScope === 'admin' || user?.accessScope === 'superadmin' || user?.accessScope === 'owner',
  },
];

function OnboardingResumeButton({ isCollapsed }) {
  const { isActive, initialized, showWelcome, resumeOnboarding, dismissed } = useOnboarding();
  const { user } = useAuth();
  
  if (!initialized || isActive || showWelcome || dismissed || user?.onboardingState?.completedAt) return null;

  return (
    <div className={`p-2 mt-auto border-t border-white/[0.06] ${isCollapsed ? 'flex justify-center' : ''}`}>
      <button 
        onClick={resumeOnboarding}
        title={isCollapsed ? "Continuar configuración" : undefined}
        className={`flex items-center gap-3 rounded-lg text-[13px] font-medium bg-[#00E887]/10 text-brand-primary hover:bg-[#00E887]/20 transition-colors duration-150 ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
      >
        <Rocket size={16} />
        {!isCollapsed && <span>Continuar config.</span>}
      </button>
    </div>
  );
}

export const Sidebar = ({ eventId, className = '' }) => {
  const { user, logout } = useAuth();
  const [branding, setBranding] = useState(null);
  const [imgError, setImgError] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (user?.accessScope === 'admin') {
      api.get('/api/organization/branding')
         .then(res => setBranding(res.data.data?.branding))
         .catch(() => {});
    }
  }, [user?.accessScope]);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  const nav = useMemo(() => {
    if (eventId) {
      const links = eventNavTemplate
        .filter((item) => item.show(user))
        .map((item) => ({
          to: item.to(eventId),
          label: item.label,
          icon: item.icon,
          premium: item.premium,
        }));
      
      if (user?.accessScope === 'superadmin' || user?.accessScope === 'saas_owner' || user?.accessScope === 'admin') {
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

    if (user?.accessScope === 'saas_owner') {
      return saasOwnerNav;
    }

    if (user?.accessScope === 'admin' || user?.accessScope === 'owner') {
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
          premium: item.premium,
        }));
    }
    
    return [];
  }, [eventId, user]);

  const handleLogout = async () => {
    await logout();
  };

  const orgName = user?.organizationName || user?.fullName || 'Workspace';

  return (
    <>
      {/* Mobile Toggle */}
      <button
        onClick={() => setIsMobileOpen(true)}
        className="md:hidden fixed right-3 top-[calc(env(safe-area-inset-top)+12px)] z-[60] min-h-11 min-w-11 bg-surface border border-border text-text-primary rounded-lg shadow-lg"
        aria-label="Abrir menú"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
      </button>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="md:hidden fixed inset-0 bg-black/60 z-[65] backdrop-blur-sm"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside className={`fixed inset-y-0 right-0 z-[70] flex h-[100dvh] flex-col self-start bg-sidebar shadow-2xl transition-[transform,width] duration-200 md:sticky md:left-0 md:right-auto md:top-0 md:translate-x-0 md:shadow-none ${isMobileOpen ? 'translate-x-0' : 'translate-x-full'} ${isCollapsed ? 'w-[72px]' : 'w-60'} ${className}`}>
        
        {/* Mobile Close */}
        <button
          onClick={() => setIsMobileOpen(false)}
          className="md:hidden absolute right-3 top-[calc(env(safe-area-inset-top)+12px)] min-h-11 min-w-11 text-text-muted hover:text-white rounded-lg hover:bg-white/10"
          aria-label="Cerrar menú"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>

        {/* ── Brand ── */}
        <div className={`flex items-center p-5 pb-4 ${isCollapsed ? 'justify-center px-3' : 'gap-3'}`}>
          <img 
            src={isCollapsed ? "/identifikte-isotipo.svg" : "/identifikte-logo-blanco.svg"} 
            alt="IdentifiKTe" 
            className={isCollapsed ? "w-10 h-10 shrink-0 drop-shadow-md" : "h-6 w-auto shrink-0 drop-shadow-md"} 
          />
        </div>

        {/* ── Workspace / User ── */}
        <div className={`mx-3 mb-3 p-3 rounded-lg bg-white/[0.03] ${isCollapsed ? 'flex justify-center' : 'flex items-center gap-3'}`}>
          {branding?.logo_url && !imgError ? (
            <img src={branding.logo_url} alt="Org" className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0" onError={() => setImgError(true)} />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-brand-green/20 text-brand-primary flex items-center justify-center font-bold text-sm shrink-0">
              {orgName[0]?.toUpperCase()}
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="font-medium text-sm text-white truncate">{user?.fullName || 'Usuario'}</div>
              <div className="text-[11px] text-text-muted capitalize truncate">{user?.role || user?.accessScope}</div>
            </div>
          )}
        </div>

        {/* ── Collapse toggle (Desktop only) ── */}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hidden md:flex absolute top-1/2 -translate-y-1/2 -right-3 z-10 w-6 h-6 bg-surface hover:bg-surface-hover border border-border text-text-secondary hover:text-text-primary focus:border-brand-primary focus:outline-none items-center justify-center rounded-md transition-[background-color,border-color,color,transform] duration-200 before:absolute before:-inset-3 shadow-sm"
          title={isCollapsed ? "Expandir menú" : "Contraer menú"}
          aria-label={isCollapsed ? "Expandir menú" : "Contraer menú"}
        >
          <ChevronLeft size={14} className={`transform transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`} />
        </button>

        {/* ── Navigation ── */}
        <nav className={`flex-1 overflow-y-auto py-1 ${isCollapsed ? 'px-2' : 'px-3'}`}>
          <div className="space-y-0.5">
            {nav.map(({ to, label, icon: Icon, premium }) => {
              const resolveActive = (routerIsActive) => to.includes('#')
                ? `${location.pathname}${location.hash}` === to
                : routerIsActive && !(to === '/superadmin/saas' && location.hash);

              return (
                <NavLink
                key={to}
                to={to}
                end={!to.endsWith('/operations')}
                title={isCollapsed ? label : undefined}
                className={({ isActive }) =>
                  `group relative flex min-h-11 items-center gap-3 rounded-lg text-[13px] font-medium transition-[background-color,color] duration-150 outline-none ${
                    resolveActive(isActive)
                      ? 'bg-brand-primary/10 text-white' 
                      : 'text-text-secondary hover:text-white hover:bg-white/[0.04]'
                  } ${isCollapsed ? 'justify-center p-2.5' : 'py-2 px-3'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active indicator bar */}
                    {resolveActive(isActive) && !isCollapsed && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-brand-primary rounded-r-full" />
                    )}
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${resolveActive(isActive) ? 'text-brand-primary' : 'text-text-muted group-hover:text-text-secondary'}`} aria-hidden="true" />
                    {!isCollapsed && <span className="flex min-w-0 items-center gap-2"><span className="truncate">{label}</span>{premium && <span className="rounded border border-brand-primary/30 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-brand-primary">PRO</span>}</span>}
                    {resolveActive(isActive) && isCollapsed && (
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 bg-brand-primary rounded-full" />
                    )}
                  </>
                )}
              </NavLink>
              );
            })}
          </div>
        </nav>

        {user?.role === 'staff' && (
          <div className={`border-t border-white/[0.06] p-2 ${isCollapsed ? 'flex justify-center' : ''}`}>
            <NavLink
              to="/notifications"
              title={isCollapsed ? 'Notificaciones' : undefined}
              aria-label="Notificaciones"
              className={({ isActive }) => `flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors duration-150 ${isActive ? 'bg-[#00E887]/10 text-[#00E887]' : 'text-text-muted hover:bg-white/[0.04] hover:text-white'} ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
            >
              <Bell size={16} />
              {!isCollapsed && <span className="flex min-w-0 flex-1 items-center justify-between gap-2"><span>Notificaciones</span><NotificationBadge /></span>}
              {isCollapsed && <NotificationBadge />}
            </NavLink>
          </div>
        )}

        {/* ── Onboarding Resume ── */}
        {user && (user.accessScope === 'admin' || user.accessScope === 'owner') && (
          <OnboardingResumeButton isCollapsed={isCollapsed} />
        )}

        {/* ── Security Profile ── */}
        <div className={`p-2 mt-auto border-t border-white/[0.06] ${isCollapsed ? 'flex justify-center' : ''}`}>
          <NavLink
            to="/profile/security"
            onClick={(event) => {
              event.preventDefault();
              navigate('/profile/security', { state: { backgroundLocation: location } });
            }}
            title={isCollapsed ? "Seguridad de la cuenta" : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-[#00E887]/10 text-[#00E887]'
                  : 'text-text-muted hover:text-white hover:bg-white/[0.04]'
              } ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`
            }
          >
            <Shield size={16} />
            {!isCollapsed && <span>Seguridad</span>}
          </NavLink>
        </div>

        {/* ── Help ── */}
        {user?.role !== 'staff' && user?.accessScope !== 'staff' && (
        <div className={`p-2 border-t border-white/[0.06] ${isCollapsed ? 'flex justify-center' : ''}`}>
          <button
            onClick={() => setIsGuideOpen(true)}
            title={isCollapsed ? "Centro de ayuda" : undefined}
            className={`flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors duration-150 text-text-muted hover:text-white hover:bg-white/[0.04] ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
          >
            <BookOpen size={16} />
            {!isCollapsed && <span>Centro de ayuda</span>}
          </button>
        </div>

        )}

        {/* ── Logout ── */}
        <div className={`p-3 mt-auto border-t border-white/[0.06] ${isCollapsed ? 'flex justify-center' : ''}`}>
          <button 
            onClick={handleLogout}
            title={isCollapsed ? "Cerrar sesión" : undefined}
            className={`flex items-center gap-2 rounded-lg text-[13px] font-medium text-text-muted hover:text-semantic-error hover:bg-semantic-error/10 transition-colors duration-150 ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
          >
            <LogOut size={16} />
            {!isCollapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {user?.role !== 'staff' && user?.accessScope !== 'staff' && <GuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} eventId={eventId} />}
    </>
  );
};

function NotificationBadge() {
  const { unreadCount } = useNotifications();
  if (!unreadCount) return null;
  return <span className="min-w-5 rounded-full bg-brand-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-4 text-background">{unreadCount > 99 ? '99+' : unreadCount}</span>;
}
