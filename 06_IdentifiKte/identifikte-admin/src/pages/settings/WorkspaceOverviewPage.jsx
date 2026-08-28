import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CreditCard, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';

const shortcuts = [
  { to: '/settings/billing', label: 'Suscripción y pagos', description: 'Plan, pagos y facturación.', icon: CreditCard },
  { to: '/settings/identity', label: 'Identidad visual', description: 'Logo y colores de tu organización.', icon: Building2 },
  { to: '/settings/emergency', label: 'Seguridad operativa', description: 'Controles de emergencia.', icon: ShieldCheck },
];

export default function WorkspaceOverviewPage() {
  const { user } = useAuth();
  const organizationName = user?.organization?.name || 'Sin configurar';
  const plan = user?.orgPlanName || 'Sin plan';
  const role = user?.role === 'owner' ? 'Propietario' : 'Administrador';

  return (
    <div className="space-y-7">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">Organización</p>
          <div className="mt-3 flex items-center gap-3"><Building2 size={20} className="text-brand-primary" /><p className="truncate text-lg font-bold text-text-primary">{organizationName}</p></div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">Plan actual</p>
          <div className="mt-3 flex items-center gap-2"><p className="text-lg font-bold text-text-primary">{plan}</p><Badge variant="success">Activo</Badge></div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">Acceso</p>
          <div className="mt-3 flex items-center gap-3"><Users size={20} className="text-brand-primary" /><p className="text-lg font-bold text-text-primary">{role}</p></div>
        </div>
      </section>
      <section>
        <div className="mb-3"><h3 className="text-base font-bold text-text-primary">Accesos rápidos</h3><p className="mt-1 text-sm text-text-secondary">Entrá directamente a las áreas que más usás.</p></div>
        <div className="grid gap-3 md:grid-cols-3">
          {shortcuts.map(({ to, label, description, icon: Icon }) => <Link key={to} to={to} className="group flex items-center justify-between rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-brand-primary/50 hover:bg-surface-hover"><span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><Icon size={17} /></span><span className="min-w-0"><strong className="block truncate text-sm text-text-primary">{label}</strong><span className="mt-0.5 block text-xs text-text-secondary">{description}</span></span></span><ArrowRight size={16} className="shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand-primary" /></Link>)}
        </div>
      </section>
    </div>
  );
}
