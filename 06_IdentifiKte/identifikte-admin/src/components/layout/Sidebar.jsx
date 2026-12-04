import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMemo, useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useOnboarding } from '../../context/OnboardingContext';
import {
  LayoutDashboard,
  CreditCard,
  BarChart3,
  LogOut,
  UserCog,
  Settings,
  Calendar,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Shield,
  Bell,
  LifeBuoy,
  ArrowUpRight,
  History,
} from 'lucide-react';
import {
  canUseEventSection,
  getLandingRoute,
} from '../../utils/access';
import { useNotifications } from '../../context/NotificationContext';
import { buildEventNavigation, buildOrganizationNavigation, eventContextStatusLabel } from './navigation';
import { getEventTemporalStatusLabel } from '../../utils/eventCompletion';
import SidebarNavigationGroup from './SidebarNavigationGroup';
import { BrandLogo } from '../ui/BrandLogo';

const superadminNav = [
  { type: 'section', label: 'Plataforma' },
  { to: '/superadmin/saas', label: 'Panel SaaS', icon: LayoutDashboard },
  { to: '/superadmin/organizations', label: 'Organizaciones', icon: Building2 },
  { to: '/superadmin/events', label: 'Todos los eventos', icon: Calendar },
  { type: 'section', label: 'Control y análisis' },
  { to: '/operations/pending', label: 'Operaciones pendientes', icon: History },
  { to: '/superadmin/users', label: 'Administradores', icon: UserCog },
  { to: '/superadmin/reports', label: 'Reportes', icon: BarChart3 },
  { to: '/superadmin/finance/incidents', label: 'Incidencias financieras', icon: CreditCard },
  { type: 'section', label: 'Gobierno' },
  { to: '/superadmin/audit', label: 'Auditoría', icon: History },
  { to: '/superadmin/configuration', label: 'Configuración', icon: Settings },
];

const saasOwnerNav = [
  { to: '/superadmin/configuration', label: 'Configuración', icon: Settings },
];

const EVENT_CONTEXT_CACHE_TTL = 30_000;
const eventContextCache = new Map();

function EventSidebarContext({ eventId, user, isCollapsed }) {
  const [event, setEvent] = useState(() => eventContextCache.get(eventId)?.value || null);
  const canReadEventSettings = ['admin', 'owner', 'superadmin'].includes(user?.accessScope)
    || canUseEventSection(user, 'event.form.manage');

  useEffect(() => {
    if (!eventId || !canReadEventSettings) return undefined;
    const cached = eventContextCache.get(eventId);
    if (cached && Date.now() - cached.savedAt < EVENT_CONTEXT_CACHE_TTL) {
      setEvent(cached.value);
    }
    let cancelled = false;
    api.get(`/api/events/${eventId}/settings`)
      .then(({ data }) => {
        const result = data?.data?.event || data?.data;
        const snapshot = { name: result?.name, status: result?.status, start_date: result?.start_date, end_date: result?.end_date };
        if (!cancelled && snapshot.name) {
          eventContextCache.set(eventId, { value: snapshot, savedAt: Date.now() });
          setEvent(snapshot);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [canReadEventSettings, eventId]);

  if (!eventId) return null;
  const eventHome = canUseEventSection(user, 'registrations.read')
    ? `/event/${eventId}`
    : getLandingRoute(user);
  const eventName = event?.name || user?.eventName || user?.event?.name || `Evento ${String(eventId).slice(0, 8)}`;
  const administrativeStatusLabel = event ? eventContextStatusLabel(event.status) : 'Contexto del evento';
  const temporalStatusLabel = getEventTemporalStatusLabel(event);
  const statusLabel = [administrativeStatusLabel, temporalStatusLabel].filter(Boolean).join(' · ');

  return <div className={`${isCollapsed ? 'mx-auto mb-4 flex w-12 justify-center' : 'mx-4 mb-4'} min-w-0`}>
    <div className={`border-l-2 border-brand-primary/50 ${isCollapsed ? 'pl-0' : 'pl-3'}`}>
      {isCollapsed ? <NavLink to={eventHome} title={`${eventName} · ${statusLabel}`} aria-label={`Ir al inicio de ${eventName}`} className="grid h-11 w-11 place-items-center rounded-xl border border-brand-primary/20 bg-brand-primary/10 text-brand-primary"><Calendar size={17} aria-hidden="true" /></NavLink> : <>
        <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-brand-primary">Evento actual</p>
        <NavLink to={eventHome} className="mt-1 flex min-w-0 items-center gap-1 text-sm font-semibold text-text-primary hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
          <span className="truncate">{eventName}</span><ArrowUpRight size={13} className="shrink-0 opacity-60" aria-hidden="true" />
        </NavLink>
        <div className="mt-1 flex min-w-0 items-center justify-between gap-2">
          <span className="truncate text-[11px] text-text-muted">{statusLabel}</span>
          {['admin', 'owner'].includes(user?.accessScope) && <NavLink to="/dashboard" className="shrink-0 text-[11px] font-semibold text-text-secondary hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Todos los eventos</NavLink>}
          {user?.accessScope === 'superadmin' && <NavLink to="/superadmin/events" className="shrink-0 text-[11px] font-semibold text-text-secondary hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Todos los eventos</NavLink>}
        </div>
      </>}
    </div>
  </div>;
}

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
  const mobileToggleRef = useRef(null);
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
      return buildEventNavigation(eventId, user);
    }

    if (user?.accessScope === 'superadmin') {
      return superadminNav;
    }

    if (user?.accessScope === 'saas_owner') {
      return saasOwnerNav;
    }

    if (user?.accessScope === 'admin' || user?.accessScope === 'owner') {
      return buildOrganizationNavigation();
    }

    const nextEventId = user?.eventId;
    if (nextEventId) {
      return buildEventNavigation(nextEventId, user);
    }
    
    return [];
  }, [eventId, user]);

  const handleLogout = async () => {
    await logout();
  };

  const orgName = user?.organizationName || user?.organization?.name || user?.fullName || 'Workspace';
  const isSuperadmin = user?.accessScope === 'superadmin';

  return (
    <>
      {/* Mobile Toggle */}
      <button
        ref={mobileToggleRef}
        onClick={() => setIsMobileOpen(true)}
        className="md:hidden fixed left-3 top-[calc(env(safe-area-inset-top)+12px)] z-[60] grid min-h-11 min-w-11 place-items-center rounded-xl border border-border bg-surface text-text-primary shadow-xl"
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

      <aside data-app-sidebar="true" className={`fixed inset-y-0 left-0 z-[70] flex h-[100dvh] flex-col self-start border-r border-white/[0.09] ${isSuperadmin ? 'bg-[#0d1212]' : 'bg-[radial-gradient(ellipse_at_12%_2%,rgba(24,119,96,0.24),transparent_34%),linear-gradient(180deg,#10191a_0%,#0b1113_54%,#090d0f_100%)]'} shadow-2xl transition-[transform,width] duration-200 md:sticky md:top-0 md:translate-x-0 md:shadow-none ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'} ${isCollapsed ? 'w-[88px]' : 'w-[264px]'} ${className}`}>
        
        {/* Mobile Close */}
        <button
          onClick={() => setIsMobileOpen(false)}
          className="md:hidden absolute right-3 top-[calc(env(safe-area-inset-top)+12px)] min-h-11 min-w-11 text-text-muted hover:text-white rounded-lg hover:bg-white/10"
          aria-label="Cerrar menú"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>

        {/* ── Brand ── */}
        <div className={`relative flex items-center px-5 pb-4 pt-6 ${isCollapsed ? 'justify-center px-3' : 'gap-2'}`}>
          {isCollapsed ? (
            <img
              src="/identifikte-isotipo.svg"
              alt="identifikte"
              className="h-8 w-8 shrink-0 drop-shadow-[0_0_14px_rgba(37,230,179,0.22)]"
            />
          ) : (
            <span className="flex min-w-0 items-center gap-2">
              <img src="/identifikte-isotipo.svg" alt="" aria-hidden="true" className="h-7 w-7 shrink-0 drop-shadow-md" />
              <BrandLogo className="text-[21px] text-white" />
            </span>
          )}
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => setIsCollapsed(true)}
              className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.025] text-text-muted transition hover:border-brand-primary/35 hover:bg-brand-primary/10 hover:text-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/60"
              title="Contraer menú"
              aria-label="Contraer menú"
            >
              <PanelLeftClose size={18} aria-hidden="true" />
            </button>
          )}
          {isCollapsed && <button type="button" onClick={() => setIsCollapsed(false)} className="absolute -right-3 top-7 z-10 grid h-7 w-7 place-items-center rounded-full border border-white/[0.12] bg-[#10191a] text-text-muted shadow-lg transition hover:border-brand-primary/50 hover:text-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/60" title="Expandir menú" aria-label="Expandir menú"><PanelLeftOpen size={14} aria-hidden="true" /></button>}
        </div>

        {/* ── Workspace / User ── */}
        <div className={`${isCollapsed ? 'mx-auto mb-5 flex h-12 w-12 justify-center rounded-2xl border border-brand-primary/20 bg-brand-primary/[.055] p-1' : `mx-4 mb-4 flex items-center gap-3 rounded-xl border p-3 ${isSuperadmin ? 'border-white/[0.08] bg-white/[0.025]' : 'border-white/[0.1] bg-black/10'}`} transition`} title={isCollapsed ? `${orgName} · ${user?.fullName || user?.role || user?.accessScope}` : undefined}>
          {branding?.logo_url && !imgError ? (
            <img src={branding.logo_url} alt="Org" className="h-10 w-10 shrink-0 rounded-xl border border-white/10 object-cover" onError={() => setImgError(true)} />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-brand-primary bg-brand-primary/10 text-base font-bold text-brand-primary shadow-[0_0_22px_rgba(37,230,179,0.12)]">
              {orgName[0]?.toUpperCase()}
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{orgName}</div>
              <div className="mt-0.5 truncate text-[11px] text-text-muted">{user?.fullName || user?.role || user?.accessScope}</div>
            </div>
          )}
        </div>

        {eventId && <EventSidebarContext eventId={eventId} user={user} isCollapsed={isCollapsed} />}

        {/* ── Navigation ── */}
        <nav aria-label={isSuperadmin ? 'Administración de plataforma' : 'Navegación principal'} className="flex-1 overflow-y-auto px-4 py-1">
          {!isCollapsed && !isSuperadmin && <p className="mb-2 px-2 text-[10px] font-bold tracking-[0.13em] text-text-muted">NAVEGACIÓN</p>}
          <div className="space-y-1">
            {nav.map((item) => {
              if (item.type === 'group') return <SidebarNavigationGroup key={`${item.label}-${location.pathname}-${isCollapsed}-${isMobileOpen}`} item={item} isCollapsed={isCollapsed} />;
              if (item.type === 'section') {
                return !isCollapsed ? <div key={`section-${item.label}`} aria-hidden="true" className="mb-1 mt-5 border-t border-white/[0.075] px-3 pt-3 text-[9px] font-bold uppercase tracking-[0.16em] text-text-muted first:mt-0 first:border-0 first:pt-1">{item.label}</div> : null;
              }

              const { to, label, icon: Icon, premium } = item;
              const resolveActive = (routerIsActive) => routerIsActive;

              return (
                <NavLink
                key={to}
                to={to}
                end={!to.endsWith('/operations')}
                title={isCollapsed ? label : undefined}
                className={({ isActive }) =>
                  `group relative flex min-h-11 items-center gap-3 rounded-xl text-[13px] font-medium transition-[background-color,color] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/80 ${
                    resolveActive(isActive)
                      ? (isSuperadmin ? 'bg-brand-primary/[0.12] text-white shadow-[inset_2px_0_0_0_#22b982]' : 'bg-[linear-gradient(90deg,rgba(0,232,135,0.18),rgba(0,232,135,0.06))] text-white shadow-[inset_0_0_0_1px_rgba(37,230,179,0.10)]')
                      : 'text-text-secondary hover:bg-white/[0.045] hover:text-white'
                  } ${isCollapsed ? 'h-12 w-12 justify-center p-0' : 'px-3 py-2.5'}`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active indicator bar */}
                    {resolveActive(isActive) && (
                      <span className="absolute -left-4 top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-primary shadow-[0_0_14px_rgba(37,230,179,0.85)]" />
                    )}
                    <Icon className={`h-[19px] w-[19px] shrink-0 ${resolveActive(isActive) ? 'text-brand-primary' : 'text-text-muted group-hover:text-text-secondary'}`} aria-hidden="true" />
                    {!isCollapsed && <span className="flex min-w-0 items-center gap-2"><span className="truncate">{label}</span>{premium && <span className="rounded border border-brand-primary/30 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-brand-primary">PRO</span>}</span>}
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

        {(user?.accessScope === 'admin' || user?.accessScope === 'owner') && (
          <div className="px-4 py-1">
            <button
              type="button"
              onClick={(event) => {
                const focusTarget = window.matchMedia?.('(max-width: 767px)').matches ? mobileToggleRef.current : event.currentTarget;
                setIsMobileOpen(false);
                window.dispatchEvent(new CustomEvent('identifikte:open-support', { detail: { opener: focusTarget } }));
              }}
              title={isCollapsed ? 'Soporte de IdentifiKte' : undefined}
              aria-label="Abrir soporte de IdentifiKte"
              className={`flex min-h-11 items-center gap-3 rounded-xl text-[13px] font-medium text-text-muted transition-colors duration-150 hover:bg-brand-primary/10 hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
            >
              <LifeBuoy size={16} aria-hidden="true" />
              {!isCollapsed && <span>Soporte</span>}
            </button>
          </div>
        )}

        {/* ── Onboarding Resume ── */}
        {user && (user.accessScope === 'admin' || user.accessScope === 'owner') && (
          <OnboardingResumeButton isCollapsed={isCollapsed} />
        )}

        {/* ── Security Profile ── */}
        <div className={`mt-auto border-t border-white/[0.08] px-4 pb-2 pt-3 ${isCollapsed ? 'flex justify-center px-2' : ''}`}>
          <NavLink
            to="/profile/security"
            onClick={(event) => {
              event.preventDefault();
              navigate('/profile/security', { state: { backgroundLocation: location } });
            }}
            title={isCollapsed ? "Seguridad de la cuenta" : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl text-[13px] font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-[#00E887]/10 text-[#00E887]'
                  : 'text-text-muted hover:text-white hover:bg-white/[0.04]'
              } ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`
            }
          >
            <Shield size={16} />
            {!isCollapsed && <span>Seguridad de la cuenta</span>}
          </NavLink>
        </div>

        {/* ── Logout ── */}
        <div className={`px-4 pb-4 pt-1 ${isCollapsed ? 'flex justify-center px-2' : ''}`}>
          <button 
            onClick={handleLogout}
            title={isCollapsed ? "Cerrar sesión" : undefined}
            className={`flex items-center gap-2 rounded-xl text-[13px] font-medium text-text-muted transition-colors duration-150 hover:bg-semantic-error/10 hover:text-semantic-error ${isCollapsed ? 'p-2.5' : 'w-full px-3 py-2'}`}
          >
            <LogOut size={16} />
            {!isCollapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
        {!isCollapsed && (
          <div className="px-7 pb-7 pt-3">
            <span className="block h-px w-5 bg-brand-primary" />
            <p className="brand-wordmark mt-3 text-sm text-text-secondary">identifi<span className="brand-k">k</span>te</p>
            <p className="mt-1 text-xs leading-4 text-text-muted">Eventos que conectan personas.</p>
          </div>
        )}
      </aside>

    </>
  );
};

function NotificationBadge() {
  const { unreadCount } = useNotifications();
  if (!unreadCount) return null;
  return <span className="min-w-5 rounded-full bg-brand-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-4 text-background">{unreadCount > 99 ? '99+' : unreadCount}</span>;
}
