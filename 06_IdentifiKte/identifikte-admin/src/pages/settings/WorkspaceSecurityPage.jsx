import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, History, Info, KeyRound, Laptop, LockKeyhole, Mail, Monitor, ShieldCheck } from 'lucide-react';
import EmergencyControlsSection from '../../components/settings/EmergencyControlsSection';
import { Dialog } from '../../components/ui/Dialog';
import { Loader } from '../../components/ui/Loader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';

function ActionLink({ to, state, children }) {
  return <Link to={to} state={state} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-brand-primary px-4 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">{children}</Link>;
}

function ActionButton({ onClick, children }) {
  return <button type="button" onClick={onClick} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-brand-primary px-4 text-sm font-semibold text-brand-primary transition-colors hover:bg-brand-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">{children}</button>;
}

const fieldClass = 'mt-2 h-11 w-full rounded-lg border border-border bg-input-background px-3.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';

export default function WorkspaceSecurityPage() {
  const { user } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const email = user?.email || user?.organization?.email || 'Correo sin configurar';
  const mfaEnabled = Boolean(user?.mfa_enabled);
  const emailVerified = Boolean(user?.email_verified || user?.is_email_verified);
  const [activity, setActivity] = useState([]);
  const [emailOpen, setEmailOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [closingSessions, setClosingSessions] = useState(false);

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

  const closeEmailDialog = () => {
    setEmailOpen(false);
    setNewEmail('');
    setPassword('');
    setMfaCode('');
  };

  const updateEmail = async (event) => {
    event.preventDefault();
    if (!newEmail || newEmail === user?.email) return;
    try {
      setSavingEmail(true);
      const { data } = await api.patch('/api/auth/profile/email', {
        email: newEmail,
        password,
        ...(mfaEnabled ? { mfaCode } : {}),
      });
      toast.success(data.message || 'Revisá ambos correos para confirmar o cancelar el cambio.');
      closeEmailDialog();
    } catch (error) {
      toast.error(error.response?.data?.error?.message || 'No se pudo actualizar el correo.');
    } finally {
      setSavingEmail(false);
    }
  };

  const closeOtherSessions = async () => {
    try {
      setClosingSessions(true);
      const { data } = await api.delete('/api/auth/sessions/others');
      toast.success(data.message || 'Las demás sesiones fueron cerradas.');
      setSessionsOpen(false);
    } catch (error) {
      toast.error(error.response?.data?.error?.message || 'No se pudieron cerrar las otras sesiones.');
    } finally {
      setClosingSessions(false);
    }
  };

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
            <ActionLink to="/profile/security" state={{ backgroundLocation: location }}>{mfaEnabled ? 'Administrar 2FA' : 'Configurar 2FA'}</ActionLink>
          </div>
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
            <div className="flex min-w-0 items-start gap-4"><Mail size={22} className="mt-0.5 shrink-0 text-text-secondary" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h4 className="font-semibold text-text-primary">Correo de acceso</h4><p className="break-all text-sm text-text-secondary">{email}</p>{emailVerified && <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-primary"><CheckCircle2 size={16} />Verificado</span>}</div><p className="mt-2 text-sm text-text-secondary">Este correo se usa para iniciar sesión y recibir notificaciones importantes.</p></div></div>
            <ActionButton onClick={() => setEmailOpen(true)}>Gestionar</ActionButton>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start gap-4 p-5 md:p-6"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary"><Monitor size={28} /></span><div><h3 className="text-lg font-bold text-text-primary">Sesiones</h3><p className="mt-1 text-sm text-text-secondary">Revisá los dispositivos donde tu cuenta tiene acceso activo.</p></div></div>
        <div className="flex flex-col gap-4 border-t border-border-subtle p-5 sm:flex-row sm:items-center sm:justify-between md:px-6"><div className="flex items-center gap-4"><Laptop size={22} className="shrink-0 text-text-secondary" /><div><h4 className="font-semibold text-text-primary">Sesiones activas</h4><p className="mt-1 text-sm text-text-secondary">Administrá los dispositivos conectados y cerrá las sesiones que no reconozcas.</p></div></div><ActionButton onClick={() => setSessionsOpen(true)}>Revisar sesiones</ActionButton></div>
      </section>

      <div className="border-t border-border-subtle pt-5">
        <h3 className="text-lg font-bold text-text-primary">Seguridad de la organización</h3>
        <p className="mt-1 text-sm text-text-secondary">Estos controles protegen el workspace y sus operaciones; no cambian la seguridad personal de tu cuenta.</p>
      </div>
      <EmergencyControlsSection scope="organization" collapsed title="Controles de emergencia" description="Pausá temporalmente operaciones de toda la organización." />

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start gap-4 p-5 md:p-6"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary"><History size={27} /></span><div><h3 className="text-lg font-bold text-text-primary">Actividad de seguridad</h3><p className="mt-1 text-sm text-text-secondary">Cambios recientes de acceso y controles de esta organización.</p></div></div>
        <div className="divide-y divide-border-subtle border-t border-border-subtle">
          {activity.length ? activity.map((item, index) => <div key={`${item.date}-${index}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm md:px-6"><p className="text-text-secondary">{item.description}</p><time className="shrink-0 text-xs text-text-muted">{item.date ? new Date(item.date).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</time></div>) : <p className="px-5 py-4 text-sm text-text-secondary md:px-6">Todavía no hay actividad de seguridad registrada.</p>}
        </div>
      </section>

      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-sm text-text-secondary"><Info size={19} className="shrink-0" />Estas acciones quedan registradas en la auditoría del workspace.</div>

      <Dialog isOpen={emailOpen} onClose={closeEmailDialog} title="Gestionar correo de acceso" description="Actualizá la dirección que usás para iniciar sesión y recibir avisos importantes." size="wide">
        <div className="mb-6 flex items-center gap-4 rounded-xl border border-border-subtle bg-surface/60 p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Mail size={24} aria-hidden="true" /></span>
          <div className="min-w-0"><p className="text-xs font-medium text-text-secondary">Correo actual</p><p className="mt-1 truncate font-semibold text-text-primary">{email}</p></div>
          {emailVerified && <span className="ml-auto hidden items-center gap-1.5 rounded-full bg-brand-primary/10 px-3 py-1.5 text-xs font-semibold text-brand-primary sm:inline-flex"><CheckCircle2 size={14} />Verificado</span>}
        </div>
        {user?.pending_email && <div className="mb-5 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">Hay un cambio pendiente a <strong>{user.pending_email}</strong>.</div>}
        <form id="workspace-email-form" onSubmit={updateEmail}>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-text-primary">Nuevo correo electrónico<input type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="nuevo@correo.com" className={fieldClass} required /></label>
            <label className="text-sm font-semibold text-text-primary">Contraseña actual<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} required /></label>
            {mfaEnabled && <label className="text-sm font-semibold text-text-primary sm:col-span-2">Código de autenticación<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" className={fieldClass} required /></label>}
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-border-subtle bg-background/45 p-4 text-sm leading-6 text-text-secondary"><LockKeyhole size={19} className="mt-0.5 shrink-0 text-brand-primary" />Confirmaremos el cambio en la dirección nueva y avisaremos al correo actual.</div>
          <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={closeEmailDialog} className="min-h-11 rounded-lg border border-border-strong px-5 text-sm font-semibold text-text-primary hover:bg-surface-hover">Cancelar</button><button type="submit" disabled={savingEmail || !newEmail || !password || (mfaEnabled && mfaCode.length !== 6) || newEmail === user?.email} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-bold text-text-on-brand hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{savingEmail && <Loader size={17} decorative />}{savingEmail ? 'Guardando…' : 'Solicitar cambio'}</button></div>
        </form>
      </Dialog>

      <Dialog isOpen={sessionsOpen} onClose={() => setSessionsOpen(false)} title="Sesiones activas" description="Revisá dónde está abierta tu cuenta y cerrá los accesos que ya no uses." size="wide">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface/55">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-center gap-4"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Monitor size={29} aria-hidden="true" /></span><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-text-primary">Este navegador</h3><span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary/10 px-2.5 py-1 text-xs font-semibold text-brand-primary"><span className="h-2 w-2 rounded-full bg-brand-primary" />Activa ahora</span></div><p className="mt-1.5 text-sm text-text-secondary">La sesión que estás usando no se cerrará.</p></div></div>
          </div>
          <div className="border-t border-border-subtle bg-background/35 p-5 sm:p-6"><p className="text-sm leading-6 text-text-secondary">Por seguridad podés cerrar todas las demás sesiones. Tendrás que volver a iniciar sesión en esos dispositivos.</p><button type="button" onClick={closeOtherSessions} disabled={closingSessions} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-5 text-sm font-semibold text-danger transition-colors hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{closingSessions && <Loader size={17} decorative />}{closingSessions ? 'Cerrando sesiones…' : 'Cerrar todas las demás sesiones'}</button></div>
        </div>
      </Dialog>
    </div>
  );
}
