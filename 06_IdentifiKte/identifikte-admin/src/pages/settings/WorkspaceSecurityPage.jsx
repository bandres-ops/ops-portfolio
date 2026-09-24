import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, History, Info, KeyRound, Laptop, Mail, Monitor, ShieldCheck } from 'lucide-react';
import EmergencyControlsSection from '../../components/settings/EmergencyControlsSection';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

function ActionLink({ to, children }) {
  return <Link to={to} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-brand-primary px-4 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">{children}</Link>;
}

export default function WorkspaceSecurityPage() {
  const { user } = useAuth();
  const email = user?.email || user?.organization?.email || 'Correo sin configurar';
  const mfaEnabled = Boolean(user?.mfa_enabled);
  const emailVerified = Boolean(user?.email_verified || user?.is_email_verified);
  const [activity, setActivity] = useState([]);

  useEffect(() => {
    let active = true;

    api.get('/api/organization/metrics/logs')
      .then((response) => {
        if (!active) return;
        const securityActivity = (response.data?.data || []).filter((item) => /emergency|mfa|session|email|security|seguridad/i.test(item.description || '')).slice(0, 3);
        setActivity(securityActivity);
      })
      .catch(() => {
        if (active) setActivity([]);
      });

    return () => { active = false; };
  }, []);

  return (
    <div className="w-full space-y-4">
      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start gap-4 p-5 md:p-6">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary"><ShieldCheck size={29} /></span>
          <div><h3 className="text-lg font-bold text-text-primary">Seguridad de la cuenta</h3><p className="mt-1 text-sm text-text-secondary">Mantené tu cuenta segura con métodos de autenticación y un correo de acceso actualizado.</p></div>
        </div>
        <div className="divide-y divide-border-subtle border-t border-border-subtle">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
            <div className="flex items-start gap-4"><KeyRound size={22} className="mt-0.5 shrink-0 text-text-secondary" /><div><div className="flex flex-wrap items-center gap-3"><h4 className="font-semibold text-text-primary">Autenticación en dos pasos</h4><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${mfaEnabled ? 'bg-brand-primary/10 text-brand-primary' : 'bg-input-background text-text-secondary'}`}>{mfaEnabled ? 'Configurada' : 'No configurada'}</span></div><p className="mt-2 text-sm text-text-secondary">Agregá una capa extra de seguridad a tu cuenta.</p></div></div>
            <ActionLink to="/profile/security">{mfaEnabled ? 'Administrar 2FA' : 'Configurar 2FA'}</ActionLink>
          </div>
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
            <div className="flex min-w-0 items-start gap-4"><Mail size={22} className="mt-0.5 shrink-0 text-text-secondary" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h4 className="font-semibold text-text-primary">Correo de acceso</h4><p className="break-all text-sm text-text-secondary">{email}</p>{emailVerified && <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-primary"><CheckCircle2 size={16} />Verificado</span>}</div><p className="mt-2 text-sm text-text-secondary">Este correo se usa para iniciar sesión y recibir notificaciones importantes.</p></div></div>
            <ActionLink to="/profile/security">Gestionar</ActionLink>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start gap-4 p-5 md:p-6"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary"><Monitor size={28} /></span><div><h3 className="text-lg font-bold text-text-primary">Sesiones</h3><p className="mt-1 text-sm text-text-secondary">Revisá los dispositivos donde tu cuenta tiene acceso activo.</p></div></div>
        <div className="flex flex-col gap-4 border-t border-border-subtle p-5 sm:flex-row sm:items-center sm:justify-between md:px-6"><div className="flex items-center gap-4"><Laptop size={22} className="shrink-0 text-text-secondary" /><div><h4 className="font-semibold text-text-primary">Sesiones activas</h4><p className="mt-1 text-sm text-text-secondary">Administrá los dispositivos conectados y cerrá las sesiones que no reconozcas.</p></div></div><ActionLink to="/profile/security">Revisar sesiones</ActionLink></div>
      </section>

      <EmergencyControlsSection scope="organization" collapsed title="Controles de emergencia" description="Pausá temporalmente operaciones de toda la organización." />

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start gap-4 p-5 md:p-6"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary"><History size={27} /></span><div><h3 className="text-lg font-bold text-text-primary">Actividad de seguridad</h3><p className="mt-1 text-sm text-text-secondary">Cambios recientes de acceso y controles de esta organización.</p></div></div>
        <div className="divide-y divide-border-subtle border-t border-border-subtle">
          {activity.length ? activity.map((item, index) => <div key={`${item.date}-${index}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm md:px-6"><p className="text-text-secondary">{item.description}</p><time className="shrink-0 text-xs text-text-muted">{item.date ? new Date(item.date).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</time></div>) : <p className="px-5 py-4 text-sm text-text-secondary md:px-6">Todavía no hay actividad de seguridad registrada.</p>}
        </div>
      </section>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-sm text-text-secondary"><Info size={19} className="shrink-0" />Estas acciones quedan registradas en la auditoría del workspace.</div>
    </div>
  );
}
