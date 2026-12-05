import { Outlet, useLocation } from 'react-router-dom';
import { CreditCard, Palette, Shield, Webhook, Zap } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { id: 'billing', label: 'Plan y facturación', icon: CreditCard, path: '/settings/billing' },
  { id: 'brand', label: 'Marca y comunicaciones', icon: Palette, path: '/settings/identity' },
  { id: 'security', label: 'Seguridad de la organización', icon: Shield, path: '/settings/security' },
  { id: 'integrations', label: 'Integraciones', icon: Webhook, path: '/settings/integrations', enterprise: true },
  { id: 'automations', label: 'Automatizaciones', icon: Zap, path: '/settings/automations', enterprise: true },
];

const SECTION_META = {
  billing: ['Plan y facturación', 'Gestioná tu suscripción y la información de cobro.'],
  brand: ['Marca y comunicaciones', 'Definí cómo se ve y cómo se comunica tu organización.'],
  security: ['Seguridad de la cuenta y la organización', 'Los accesos personales y las protecciones compartidas tienen alcances distintos.'],
  integrations: ['Integraciones', 'Conectá IdentifiKte con tus herramientas externas.'],
  automations: ['Automatizaciones', 'Creá reglas compartidas para simplificar la operación de tus eventos.'],
};

function getSection(pathname) {
  if (pathname.startsWith('/settings/domain') || pathname.startsWith('/settings/identity')) return 'brand';
  if (pathname.startsWith('/settings/emergency') || pathname.startsWith('/settings/security')) return 'security';
  const match = SECTIONS.find((section) => pathname.startsWith(section.path));
  return match?.id || 'billing';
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
        <header className="border-b border-border-subtle bg-header-background">
          <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 md:px-8 md:py-9 xl:px-10">
            <h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">{description} · {user?.organization?.name || 'Tu organización'}</p>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 md:px-8 md:py-10 xl:px-10">
          <section className="min-w-0">
            <div key={location.pathname} className="min-w-0"><Outlet /></div>
          </section>
        </div>
      </main>
    </div>
  );
}

export { SECTIONS };
