import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Settings, CreditCard, Palette, Shield, Webhook, Zap } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { id: 'general', label: 'General', icon: Settings, path: '/settings' },
  { id: 'billing', label: 'Plan y facturación', icon: CreditCard, path: '/settings/billing' },
  { id: 'brand', label: 'Marca y comunicaciones', icon: Palette, path: '/settings/identity' },
  { id: 'security', label: 'Seguridad', icon: Shield, path: '/settings/security' },
  { id: 'integrations', label: 'Integraciones', icon: Webhook, path: '/settings/integrations', enterprise: true },
  { id: 'automations', label: 'Automatizaciones', icon: Zap, path: '/settings/automations', enterprise: true },
];

const SECTION_META = {
  general: ['General', 'Estado y datos principales de tu organización.'],
  billing: ['Plan y facturación', 'Gestioná tu suscripción y la información de cobro.'],
  brand: ['Marca y comunicaciones', 'Definí cómo se ve y cómo se comunica tu organización.'],
  security: ['Seguridad', 'Protegé el acceso a tu organización y controlá situaciones excepcionales.'],
  integrations: ['Integraciones', 'Conectá IdentifiKte con tus herramientas externas.'],
  automations: ['Automatizaciones', 'Creá reglas compartidas para simplificar la operación de tus eventos.'],
};

function getSection(pathname) {
  if (pathname.startsWith('/settings/domain') || pathname.startsWith('/settings/identity')) return 'brand';
  if (pathname.startsWith('/settings/emergency') || pathname.startsWith('/settings/security')) return 'security';
  const match = SECTIONS.find((section) => section.id !== 'general' && pathname.startsWith(section.path));
  return match?.id || 'general';
}

export default function SaaSSettingsLayout() {
  const location = useLocation();
  const { user } = useAuth();
  const isCallback = location.pathname.includes('/mp-callback');
  const activeId = getSection(location.pathname);
  const [title, description] = SECTION_META[activeId];

  if (isCallback) {
    return (
      <div className="flex h-screen min-h-0 overflow-hidden bg-background">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto p-5 md:p-8 custom-scrollbar"><Outlet /></main>
      </div>
    );
  }

  return (
    <div className="flex h-screen min-h-0 overflow-hidden bg-background">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <header className="border-b border-border bg-header-background">
          <div className="w-full px-4 py-6 sm:px-6 md:px-8 md:py-8 xl:px-10">
            <div className="flex items-start gap-4">
              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary sm:flex"><Settings size={21} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-primary">Workspace</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-text-primary md:text-[28px]">Configuración del workspace</h1>
                <p className="mt-1 max-w-2xl text-sm text-text-secondary">Administrá la organización, la marca y los servicios compartidos de {user?.organization?.name || 'tu organización'}.</p>
              </div>
            </div>
          </div>
        </header>

        <div className="w-full px-4 py-7 sm:px-6 md:px-8 md:py-10 xl:px-10">
          <div className="grid min-w-0 gap-7 xl:grid-cols-[260px_minmax(0,1fr)] xl:gap-9">
            <nav aria-label="Secciones de configuración" className="rounded-2xl border border-border bg-surface p-2.5 xl:self-start">
              {SECTIONS.map(({ id, label, icon: Icon, path, enterprise }) => (
                <NavLink
                  key={id}
                  to={path}
                  end={id === 'general'}
                  aria-current={activeId === id ? 'page' : undefined}
                  className={() => `group mb-1 flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors last:mb-0 ${activeId === id ? 'bg-brand-primary/15 text-brand-primary shadow-[inset_3px_0_0_0_var(--color-brand-primary)]' : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {enterprise && <span className="rounded-md border border-brand-primary/35 bg-brand-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-primary">Enterprise</span>}
                </NavLink>
              ))}
            </nav>
            <section className="min-w-0">
              <div className="mb-7">
                <h2 className="text-xl font-bold tracking-tight text-text-primary md:text-2xl">{title}</h2>
                <p className="mt-1 text-sm text-text-secondary">{description}</p>
              </div>
              <div key={location.pathname} className="min-w-0"><Outlet /></div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export { SECTIONS };
