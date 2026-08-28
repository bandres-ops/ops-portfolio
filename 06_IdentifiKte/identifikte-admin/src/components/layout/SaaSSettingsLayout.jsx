import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Settings, CreditCard, Palette, Mail, Activity, AlertTriangle, Webhook, Zap } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { id: 'summary', label: 'Resumen', icon: Activity, path: '/settings' },
  { id: 'billing', label: 'Suscripción y pagos', icon: CreditCard, path: '/settings/billing' },
  { id: 'identity', label: 'Identidad visual', icon: Palette, path: '/settings/identity' },
  { id: 'domain', label: 'Dominios y correos', icon: Mail, path: '/settings/domain' },
  { id: 'emergency', label: 'Seguridad operativa', icon: AlertTriangle, path: '/settings/emergency' },
  { id: 'integrations', label: 'Integraciones', icon: Webhook, path: '/settings/integrations' },
  { id: 'automations', label: 'Automatizaciones', icon: Zap, path: '/settings/automations' },
];

const SECTION_META = {
  summary: ['Resumen del workspace', 'Una vista rápida del estado y los accesos de tu organización.'],
  billing: ['Suscripción y pagos', 'Gestioná tu plan, suscripción y facturación de IdentifiKTe.'],
  identity: ['Identidad visual', 'Personalizá la apariencia de tus eventos, correos y tickets.'],
  domain: ['Dominios y correos', 'Configurá la identidad de envío y los dominios de tu organización.'],
  emergency: ['Seguridad operativa', 'Pausá acciones concretas ante una situación excepcional.'],
  integrations: ['Integraciones', 'Gestioná pagos, conexiones externas y herramientas de integración.'],
  automations: ['Automatizaciones', 'Configurá reglas para operar eventos y organizaciones.'],
};

function getSection(pathname) {
  const match = SECTIONS.find((section) => section.id !== 'summary' && pathname.startsWith(section.path));
  return match?.id || 'summary';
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
          <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 md:px-8 md:py-8 xl:px-10">
            <div className="flex items-start gap-4">
              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary sm:flex"><Settings size={21} /></div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-primary">Workspace</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-text-primary md:text-[28px]">Configuración del Workspace</h1>
                <p className="mt-1 max-w-2xl text-sm text-text-secondary">Administrá la identidad, suscripción y comunicaciones de {user?.organization?.name || 'tu organización'}.</p>
              </div>
            </div>
            <nav aria-label="Secciones de configuración" className="mt-7 -mb-px flex gap-1 overflow-x-auto pb-1">
              {SECTIONS.map(({ id, label, icon: Icon, path }) => (
                <NavLink
                  key={id}
                  to={path}
                  end={id === 'summary'}
                  aria-current={activeId === id ? 'page' : undefined}
                  className={({ isActive }) => `flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${isActive ? 'border-brand-primary text-text-primary' : 'border-transparent text-text-muted hover:border-border hover:text-text-primary'}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-6 md:px-8 md:py-10 xl:px-10">
          <div className="mb-7">
            <h2 className="text-xl font-bold tracking-tight text-text-primary md:text-2xl">{title}</h2>
            <p className="mt-1 text-sm text-text-secondary">{description}</p>
          </div>
          <div key={location.pathname} className="min-w-0"><Outlet /></div>
        </div>
      </main>
    </div>
  );
}

export { SECTIONS };
