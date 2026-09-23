import { Link } from 'react-router-dom';
import { ExternalLink, KeyRound, Laptop, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import EmergencyControlsSection from '../../components/settings/EmergencyControlsSection';
import { useAuth } from '../../context/AuthContext';

function SecurityRow({ icon: Icon, title, description, action, to }) {
  const content = <><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><Icon size={19} /></span><span className="min-w-0 flex-1"><span className="block font-semibold text-text-primary">{title}</span><span className="mt-1 block text-sm text-text-secondary">{description}</span></span>{action && <span className="shrink-0">{action}</span>}</>;
  return to ? <Link to={to} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-hover">{content}</Link> : <div className="flex items-center gap-4 px-5 py-4">{content}</div>;
}

export default function WorkspaceSecurityPage() {
  const { user } = useAuth();
  const email = user?.email || user?.organization?.email || 'Correo sin configurar';

  return <div className="space-y-5">
    <section className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex items-start gap-3 border-b border-border-subtle px-5 py-5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><ShieldCheck size={20} /></span><div><h3 className="font-bold text-text-primary">Seguridad de la cuenta</h3><p className="mt-1 text-sm text-text-secondary">Administrá el inicio de sesión y las verificaciones de tu cuenta.</p></div></div>
      <div className="divide-y divide-border-subtle">
        <SecurityRow icon={KeyRound} title="Autenticación en dos pasos" description="Sumá una verificación adicional al iniciar sesión." to="/profile/security" action={<Button variant="outline" size="compact">Configurar 2FA</Button>} />
        <SecurityRow icon={Mail} title="Correo de acceso" description={email} to="/profile/security" action={<Button variant="outline" size="compact">Gestionar</Button>} />
      </div>
    </section>
    <section className="overflow-hidden rounded-2xl border border-border bg-surface"><SecurityRow icon={Laptop} title="Sesiones activas" description="Revisá los dispositivos con acceso a tu cuenta." to="/profile/security" action={<span className="flex items-center gap-2 text-sm font-semibold text-brand-primary">Revisar <ExternalLink size={15} /></span>} /></section>
    <EmergencyControlsSection scope="organization" collapsed title="Controles de emergencia" description="Pausá temporalmente operaciones de toda la organización." />
    <p className="flex items-center gap-2 px-1 text-xs text-text-muted"><ShieldCheck size={15} />Estas acciones quedan registradas en la auditoría del workspace.</p>
  </div>;
}
