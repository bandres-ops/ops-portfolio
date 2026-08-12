import { NavLink, Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Settings, CreditCard, Palette, Mail } from 'lucide-react';

const SETTINGS_TABS = [
  { path: '/settings/billing', label: 'Suscripción y Pagos', icon: CreditCard },
  { path: '/settings/identity', label: 'Identidad Visual', icon: Palette },
  { path: '/settings/domain', label: 'Dominios y Correos', icon: Mail }
];

export default function SaaSSettingsLayout() {
  return (
    <div className="flex h-screen bg-surface-base overflow-hidden relative">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative z-10">
        
        <header className="px-8 py-6 border-b border-border-subtle bg-transparent shrink-0">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <Settings size={20} />
            </div>
            <div>
              <h1 className="text-2xl font-black text-text-primary uppercase tracking-tight">Configuración del Workspace</h1>
              <p className="text-sm font-semibold text-text-secondary">Administra los recursos globales de tu organización.</p>
            </div>
          </div>

          <nav className="flex gap-6 mt-6 overflow-x-auto [&::-webkit-scrollbar]:hidden">
            {SETTINGS_TABS.map(tab => (
              <NavLink
                key={tab.path}
                to={tab.path}
                className={({ isActive }) => 
                  `flex items-center gap-2 pb-3 px-1 text-sm font-bold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive 
                      ? 'border-brand-primary text-brand-primary' 
                      : 'border-transparent text-text-tertiary hover:text-text-primary hover:border-border-default'
                  }`
                }
              >
                <tab.icon size={16} />
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <div className="max-w-4xl mx-auto">
            <Outlet />
          </div>
        </div>

      </main>
    </div>
  );
}
// Vite HMR Cache Bust: 2026-07-03
