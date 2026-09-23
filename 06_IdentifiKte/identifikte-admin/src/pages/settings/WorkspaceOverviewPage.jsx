import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CreditCard, Megaphone, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';

const shortcuts = [
  { to: '/settings/billing', label: 'Plan y facturación', description: 'Suscripción, pagos y comprobantes.', icon: CreditCard },
  { to: '/settings/identity', label: 'Marca y comunicaciones', description: 'Logo, correo y dominio de la organización.', icon: Megaphone },
  { to: '/settings/security', label: 'Seguridad', description: 'Cuenta y controles operativos.', icon: ShieldCheck },
];

export default function WorkspaceOverviewPage() {
  const { user } = useAuth();
  const organizationName = user?.organization?.name || 'Sin configurar';
  const plan = user?.orgPlanName || 'Sin plan';
  const role = user?.role === 'owner' ? 'Propietario' : 'Administrador';

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-border bg-surface p-5 md:p-6">
        <div className="flex min-w-0 items-center gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Building2 size={22} /></span><div className="min-w-0"><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">Organización</p><p className="mt-1 truncate text-lg font-bold text-text-primary">{organizationName}</p><p className="mt-1 text-sm text-text-secondary">Acceso: {role}</p></div></div>
        <div className="rounded-xl border border-border-subtle bg-background/40 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">Plan actual</p><div className="mt-1 flex items-center gap-2"><p className="font-bold text-text-primary">{plan}</p><Badge variant="success">Activo</Badge></div></div>
      </section>
      <section>
        <div className="mb-3"><h3 className="text-base font-bold text-text-primary">Accesos rápidos</h3><p className="mt-1 text-sm text-text-secondary">Entrá directamente a las áreas que más usás.</p></div>
        <div className="divide-y divide-border-subtle border-y border-border-subtle">
          {shortcuts.map(({ to, label, description, icon: Icon }) => <Link key={to} to={to} className="group flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-hover"><span className="flex min-w-0 items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-primary/10 text-brand-primary"><Icon size={16} /></span><span className="min-w-0"><strong className="block truncate text-sm text-text-primary">{label}</strong><span className="mt-0.5 block text-xs text-text-secondary">{description}</span></span></span><ArrowRight size={16} className="shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand-primary" /></Link>)}
        </div>
      </section>
    </div>
  );
}
