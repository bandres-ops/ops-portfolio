import React, { useEffect, useRef, useState } from 'react';
import { useLocation, Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Settings, CreditCard, Palette, Mail, Activity } from 'lucide-react';
import OrgBillingSection from '../../pages/settings/OrgBillingSection';
import OrgIdentitySection from '../../pages/settings/OrgIdentitySection';
import OrgDomainSection from '../../pages/settings/OrgDomainSection';
import { Badge } from '../ui/Badge';
import { useAuth } from '../../context/AuthContext';

const SECTIONS = [
  { id: 'summary', label: 'Resumen', icon: Activity, path: '/settings' },
  { id: 'billing', label: 'Suscripción y pagos', icon: CreditCard, path: '/settings/billing' },
  { id: 'identity', label: 'Identidad visual', icon: Palette, path: '/settings/identity' },
  { id: 'domain', label: 'Dominios y correos', icon: Mail, path: '/settings/domain' }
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
    domain: useRef(null)
  };

  // Handle special routes like mp-callback that just need the Outlet
  if (location.pathname.includes('/mp-callback')) {
    return (
      <div className="flex h-screen bg-surface-base overflow-hidden relative">
        <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
        <Sidebar />
        <main className="flex-1 flex flex-col h-screen overflow-hidden relative z-10 p-8 custom-scrollbar">
          <Outlet />
        </main>
      </div>
    );
  }

  // ScrollSpy logic on mount based on initial route
  useEffect(() => {
    let target = 'summary';
    if (location.pathname.includes('billing')) target = 'billing';
    else if (location.pathname.includes('identity')) target = 'identity';
    else if (location.pathname.includes('domain')) target = 'domain';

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
    <div className="flex h-screen bg-surface-base overflow-hidden relative">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative z-10">
        
        {/* Header */}
        <header className="px-5 md:px-8 pt-8 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <Settings size={20} />
            </div>
            <div>
              <h1 className="text-2xl md:text-[28px] font-bold text-text-primary tracking-tight">Configuración del Workspace</h1>
              <p className="text-sm text-text-secondary mt-1 hidden md:block">Administrá la identidad, suscripción y comunicaciones de tu organización.</p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 md:px-8 pb-12 custom-scrollbar scroll-smooth" id="settings-scroll-container">
          <div className="max-w-[1200px] mx-auto flex flex-col lg:flex-row gap-8 items-start">
            
            {/* Index / Sidebar Navigation */}
            <aside className="w-full lg:w-56 shrink-0 sticky top-0 lg:top-4 bg-surface-base/95 backdrop-blur z-20 py-4 lg:py-0 border-b border-border-default lg:border-none lg:bg-transparent -mx-5 px-5 lg:mx-0 lg:px-0">
              <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible [&::-webkit-scrollbar]:hidden pb-1 lg:pb-0">
                {SECTIONS.map(section => (
                  <button
                    key={section.id}
                    onClick={() => scrollToSection(section.id)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                      activeSection === section.id 
                        ? 'bg-brand-primary/10 text-brand-primary' 
                        : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                    }`}
                  >
                    <section.icon size={16} />
                    {section.label}
                  </button>
                ))}
              </nav>
            </aside>

            {/* Main Content Areas */}
            <div className="flex-1 flex flex-col gap-16 pb-32 min-w-0 w-full pt-4 lg:pt-0">
              
              <section id="summary" ref={sectionRefs.summary} className="space-y-4 scroll-mt-24">
                <h2 className="text-xl font-bold text-text-primary">Resumen del workspace</h2>
                <div className="bg-surface-overlay border border-border-default rounded-xl p-6 flex flex-col sm:flex-row gap-6 items-center sm:items-start">
                  <div className="w-16 h-16 rounded-lg bg-surface-input flex items-center justify-center shrink-0 border border-border-subtle overflow-hidden text-2xl font-black text-text-tertiary">
                     {user?.name?.charAt(0) || 'W'}
                  </div>
                  <div className="flex-1 text-center sm:text-left">
                    <h3 className="text-lg font-bold text-text-primary">{user?.name || 'Mi Organización'}</h3>
                    <p className="text-sm text-text-secondary mb-3">Propietario: {user?.email}</p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                       <Badge variant="success">Workspace Activo</Badge>
                       <Badge variant="default" className="text-brand-primary bg-brand-primary/10">{user?.role || 'Admin'}</Badge>
                    </div>
                  </div>
                </div>
              </section>

              <hr className="border-border-subtle" />

              <section id="billing" ref={sectionRefs.billing} className="scroll-mt-24">
                 <h2 className="text-xl font-bold text-text-primary mb-6">Suscripción y pagos</h2>
                 <OrgBillingSection />
              </section>

              <hr className="border-border-subtle" />

              <section id="identity" ref={sectionRefs.identity} className="scroll-mt-24">
                 <h2 className="text-xl font-bold text-text-primary mb-6">Identidad visual</h2>
                 <OrgIdentitySection />
              </section>

              <hr className="border-border-subtle" />

              <section id="domain" ref={sectionRefs.domain} className="scroll-mt-24">
                 <h2 className="text-xl font-bold text-text-primary mb-6">Dominios y correos</h2>
                 <OrgDomainSection />
              </section>

            </div>
          </div>
        </div>

      </main>
    </div>
  );
}
