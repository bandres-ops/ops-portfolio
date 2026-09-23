import { Building2, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';

export default function WorkspaceOverviewPage() {
  const { user } = useAuth();
  const organizationName = user?.organization?.name || 'Sin configurar';
  const plan = user?.orgPlanName || 'Sin plan';
  const role = user?.role === 'owner' ? 'Propietario' : 'Administrador';

  return (
    <div className="max-w-3xl space-y-5">
      <section className="rounded-2xl border border-border bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Building2 size={22} /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">Organización</p>
              <p className="mt-1 truncate text-lg font-bold text-text-primary">{organizationName}</p>
              <p className="mt-1 text-sm text-text-secondary">Acceso: {role}</p>
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-background/40 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">Plan actual</p>
            <div className="mt-1 flex items-center gap-2"><p className="font-bold text-text-primary">{plan}</p><Badge variant="success">Activo</Badge></div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary/10 text-brand-primary"><ShieldCheck size={18} /></span>
          <div>
            <h3 className="text-base font-bold text-text-primary">Configuración del workspace</h3>
            <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">Usá el menú lateral para administrar la suscripción, la marca, la seguridad y los servicios compartidos de la organización.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
