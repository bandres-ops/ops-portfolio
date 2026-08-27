import React, { useEffect, useRef, useState } from 'react';
import { useLocation, Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Settings, CreditCard, Palette, Mail, Activity, Users, AlertTriangle, Webhook, Zap } from 'lucide-react';
import OrgBillingSection from '../../pages/settings/OrgBillingSection';
import OrgIdentitySection from '../../pages/settings/OrgIdentitySection';
import OrgDomainSection from '../../pages/settings/OrgDomainSection';
import EmergencyControlsSection from '../settings/EmergencyControlsSection';
import OrgWebhooksSection from '../../pages/settings/OrgWebhooksSection';
import OrganizationAutomationsSection from '../../pages/settings/OrganizationAutomationsSection';
import OrgApiKeysSection from '../../pages/settings/OrgApiKeysSection';
import OrgConnectorsSection from '../../pages/settings/OrgConnectorsSection';
import { Badge } from '../ui/Badge';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { id: 'summary', label: 'Resumen', icon: Activity, path: '/settings' },
  { id: 'billing', label: 'Suscripción y pagos', icon: CreditCard, path: '/settings/billing' },
  { id: 'identity', label: 'Identidad visual', icon: Palette, path: '/settings/identity' },
  { id: 'domain', label: 'Dominios y correos', icon: Mail, path: '/settings/domain' },
  { id: 'emergency', label: 'Seguridad operativa', icon: AlertTriangle, path: '/settings/emergency' },
  { id: 'integrations', label: 'Integraciones', icon: Webhook, path: '/settings/integrations' },
  { id: 'automations', label: 'Automatizaciones', icon: Zap, path: '/settings/automations' }
];

export default function SaaSSettingsLayout() {
  const location = useLocation();
  const { user } = useAuth();
  
  const [activeSection, setActiveSection] = useState('summary');
  
  // Refs for sections
  const sectionRefs = {
    summary: useRef(null),
    billing: useRef(null),
    identity: useRef(null),
    domain: useRef(null),
    emergency: useRef(null),
    integrations: useRef(null),
    automations: useRef(null)
  };


  // ScrollSpy logic on mount based on initial route
  useEffect(() => {
    let target = 'summary';
    if (location.pathname.includes('billing')) target = 'billing';
    else if (location.pathname.includes('identity')) target = 'identity';
    else if (location.pathname.includes('domain')) target = 'domain';
    else if (location.pathname.includes('emergency')) target = 'emergency';
    else if (location.pathname.includes('integrations')) target = 'integrations';
    else if (location.pathname.includes('automations')) target = 'automations';

    if (sectionRefs[target]?.current) {
      // Small timeout to allow children to mount
      setTimeout(() => {
        sectionRefs[target].current?.scrollIntoView({ behavior: 'smooth' });
        setActiveSection(target);
      }, 100);
    }
  }, [location.pathname]);

  // Handle Intersection Observer for updating active section on scroll
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      // Find the most visible intersecting entry
      const visibleEntries = entries.filter(e => e.isIntersecting);
      if (visibleEntries.length > 0) {
        // Just pick the first one hitting the top area
        setActiveSection(visibleEntries[0].target.id);
      }
    }, { rootMargin: '-100px 0px -60% 0px' });

    Object.values(sectionRefs).forEach(ref => {
      if (ref.current) observer.observe(ref.current);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id) => {
    if (sectionRefs[id]?.current) {
      sectionRefs[id].current.scrollIntoView({ behavior: 'smooth' });
      setActiveSection(id);
      window.history.replaceState(null, '', SECTIONS.find(s => s.id === id).path);
    }
  };

  return (
    <div className="flex h-screen bg-background overflow-hidden relative flex-col md:flex-row">
      <Sidebar />
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative z-10">
        
        {location.pathname.includes('/mp-callback') ? (
          <div className="flex-1 flex flex-col overflow-hidden relative z-10 p-8 custom-scrollbar">
            <Outlet />
          </div>
        ) : (
          <>
            {/* Header */}
            <header className="px-5 md:px-8 py-8 shrink-0 bg-header-background border-b border-border">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-surface-white/10 text-text-primary flex items-center justify-center">
                  <Settings size={24} />
                </div>
                <div>
                  <h1 className="text-2xl md:text-[28px] font-bold text-text-primary tracking-tight">Configuración del Workspace</h1>
                  <p className="text-sm text-[#F4F6F5]/80 mt-1 hidden md:block">Administrá la identidad, suscripción y comunicaciones de tu organización.</p>
                </div>
              </div>

              <nav className="flex items-center gap-2 mt-6 overflow-x-auto pb-2 custom-scrollbar hide-scrollbar-arrows">
                {SECTIONS.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => scrollToSection(item.id)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                      activeSection === item.id 
                        ? 'bg-surface-white/10 text-text-primary shadow-sm ring-1 ring-white/10' 
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-white/5'
                    }`}
                  >
                    <item.icon size={16} className={activeSection === item.id ? 'text-text-primary' : 'text-text-secondary'} />
                    {item.label}
                  </button>
                ))}
              </nav>
            </header>

            {/* Scrollable Content Area */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden relative scroll-smooth custom-scrollbar bg-background">
              <div className="max-w-5xl mx-auto p-5 md:p-8 space-y-12 pb-32">
                
                <section id="summary" ref={sectionRefs.summary} className="scroll-mt-8 group">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <h2 className="text-2xl font-bold text-text-primary tracking-tight">Resumen</h2>
                      <p className="text-sm text-text-secondary mt-1">Estado general de tu organización y configuraciones principales.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-surface border border-border p-5 rounded-xl shadow-sm transition-colors hover:border-brand-primary/30">
                      <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1">Organización</p>
                      <p className="text-lg font-bold text-text-primary truncate">{user?.organization?.name || 'No configurada'}</p>
                    </div>
                    <div className="bg-surface border border-border p-5 rounded-xl shadow-sm transition-colors hover:border-brand-primary/30">
                      <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1">Plan Actual</p>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-bold text-text-primary truncate">{user?.orgPlanName || 'Sin Plan'}</p>
                        {user?.orgPlanName && <Badge variant="success">Activo</Badge>}
                      </div>
                    </div>
                    <div className="bg-surface border border-border p-5 rounded-xl shadow-sm transition-colors hover:border-brand-primary/30">
                      <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1">Roles</p>
                      <p className="text-sm font-medium text-text-primary mt-1 flex items-center gap-2">
                        <Users size={16} className="text-brand-primary" />
                        <span>{user?.role === 'owner' ? 'Propietario' : 'Administrador'}</span>
                      </p>
                    </div>
                  </div>
                </section>

                <hr className="border-border/50" />

                <section id="billing" ref={sectionRefs.billing} className="scroll-mt-8">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-text-primary tracking-tight">Suscripción y pagos</h2>
                    <p className="text-sm text-text-secondary mt-1">Gestioná tu plan, pasarelas de pago y facturación.</p>
                  </div>
                  <OrgBillingSection />
                </section>

                <hr className="border-border/50" />

                <section id="identity" ref={sectionRefs.identity} className="scroll-mt-8">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-text-primary tracking-tight">Identidad visual</h2>
                    <p className="text-sm text-text-secondary mt-1">Personalizá la apariencia de tus eventos, correos y tickets.</p>
                  </div>
                  <OrgIdentitySection />
                </section>

                <hr className="border-border/50" />

                <section id="domain" ref={sectionRefs.domain} className="scroll-mt-8">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-text-primary tracking-tight">Dominios y correos</h2>
                    <p className="text-sm text-text-secondary mt-1">Configurá remitentes personalizados y dominios para tu organización.</p>
                  </div>
                  <OrgDomainSection />
                </section>

                <hr className="border-border/50" />

                <section id="integrations" ref={sectionRefs.integrations} className="scroll-mt-8">
                  <div className="mb-6"><h2 className="text-2xl font-bold text-text-primary tracking-tight">Integraciones</h2><p className="text-sm text-text-secondary mt-1">Conectá servicios externos con eventos seguros.</p></div>
                  <OrgWebhooksSection />
                  <div className="my-8 border-t border-border/50" />
                  <OrgApiKeysSection />
                  <div className="my-8 border-t border-border/50" />
                  <OrgConnectorsSection />
                </section>

                <hr className="border-border/50" />

                <section id="emergency" ref={sectionRefs.emergency} className="scroll-mt-8">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-text-primary tracking-tight">Seguridad operativa</h2>
                    <p className="text-sm text-text-secondary mt-1">Pausá acciones concretas de la organización ante una situación excepcional.</p>
                  </div>
                  <EmergencyControlsSection scope="organization" title="Controles de emergencia · Organización" description="Estas acciones afectan las operaciones de toda tu organización." />
                </section>

                <hr className="border-border/50" />

                <section id="automations" ref={sectionRefs.automations} className="scroll-mt-8">
                  <OrganizationAutomationsSection />
                </section>

              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
