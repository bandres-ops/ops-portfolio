import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, KeyRound, Lock, Mail, Monitor, ShieldCheck, X } from 'lucide-react';
import { Loader } from '../../components/ui/Loader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { getLandingRoute } from '../../utils/access';

const fieldClass = 'h-11 w-full rounded-lg border border-border bg-input-background px-3.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';
const secondaryButtonClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-border-strong px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary disabled:cursor-not-allowed disabled:opacity-50';
const primaryButtonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-bold text-text-on-brand transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50';

export default function SecurityProfilePage({ onClose }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const modalRef = useRef(null);
  const closeSecurity = useCallback(() => {
    if (onClose) onClose();
    else if (['admin', 'owner', 'saas_owner'].includes(user?.accessScope)) navigate('/settings/security', { replace: true });
    else navigate(getLandingRoute(user), { replace: true });
  }, [navigate, onClose, user]);
  const [loading, setLoading] = useState(false);
  const [closingSessions, setClosingSessions] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(user?.mfa_enabled || false);
  const [setupData, setSetupData] = useState(null);
  const [showDisableMfa, setShowDisableMfa] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [emailEditing, setEmailEditing] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [emailChangeMfaCode, setEmailChangeMfaCode] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState(false);

  useEffect(() => {
    if (user?.mfa_enabled !== undefined) setMfaEnabled(user.mfa_enabled);
  }, [user]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSecurity();
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusable = [...modalRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [closeSecurity]);

  const startSetup = async () => {
    try {
      setLoading(true);
      const { data } = await api.post('/api/auth/mfa/setup');
      setSetupData(data.data);
      setRecoveryCodes(null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al iniciar la configuración de 2FA');
    } finally {
      setLoading(false);
    }
  };

  const enableMfa = async (event) => {
    event.preventDefault();
    if (!setupData || !mfaCode) return;
    try {
      setLoading(true);
      const { data } = await api.post('/api/auth/mfa/enable', { setupToken: setupData.setupToken, code: mfaCode });
      setMfaEnabled(true);
      setSetupData(null);
      setMfaCode('');
      setRecoveryCodes(data.data.recoveryCodes);
      toast.success('Autenticación en dos pasos activada.');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Código incorrecto');
    } finally {
      setLoading(false);
    }
  };

  const disableMfa = async (event) => {
    event.preventDefault();
    try {
      setLoading(true);
      await api.post('/api/auth/mfa/disable', { password, code: mfaCode });
      setMfaEnabled(false);
      setShowDisableMfa(false);
      setPassword('');
      setMfaCode('');
      toast.success('Autenticación en dos pasos desactivada.');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al deshabilitar 2FA');
    } finally {
      setLoading(false);
    }
  };

  const updateEmail = async (event) => {
    event.preventDefault();
    if (!newEmail || newEmail === user?.email) return;
    try {
      setUpdatingEmail(true);
      const { data } = await api.patch('/api/auth/profile/email', {
        email: newEmail,
        password: emailChangePassword,
        ...(mfaEnabled ? { mfaCode: emailChangeMfaCode } : {}),
      });
      toast.success(data.message || 'Revisá ambos correos para confirmar o cancelar el cambio.');
      setNewEmail('');
      setEmailChangePassword('');
      setEmailChangeMfaCode('');
      setEmailEditing(false);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al actualizar el correo');
    } finally {
      setUpdatingEmail(false);
    }
  };

  const closeOtherSessions = async () => {
    try {
      setClosingSessions(true);
      const { data } = await api.delete('/api/auth/sessions/others');
      toast.success(data.message || 'Las demás sesiones fueron cerradas.');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'No se pudieron cerrar las otras sesiones');
    } finally {
      setClosingSessions(false);
    }
  };

  const canSaveEmail = emailEditing && newEmail && emailChangePassword && (!mfaEnabled || emailChangeMfaCode) && newEmail !== user?.email;

  return (
    <div className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-black/80 p-3 font-sans text-text-primary backdrop-blur-[3px] sm:p-6">
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="security-profile-title" tabIndex={-1} className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl border border-border-strong bg-background shadow-2xl outline-none sm:max-h-[calc(100dvh-3rem)]">
        <button type="button" onClick={closeSecurity} aria-label="Cerrar seguridad de la cuenta" className="absolute right-5 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><X size={23} aria-hidden="true" /></button>

        <div className="min-h-0 overflow-y-auto px-5 pb-6 pt-7 custom-scrollbar sm:px-8 sm:pb-8 sm:pt-9">
          <header className="flex items-start gap-4 pr-12">
            <ShieldCheck size={52} strokeWidth={1.8} className="shrink-0 text-brand-primary" aria-hidden="true" />
            <div><h1 id="security-profile-title" className="text-2xl font-bold tracking-tight sm:text-3xl">Seguridad de la cuenta</h1><p className="mt-1 text-sm text-text-secondary sm:text-base">Protegé el acceso y mantené tus datos actualizados.</p></div>
          </header>

          <div className="mt-6 flex min-h-12 flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-surface/55 px-5 py-3 text-sm">
            <span className="inline-flex items-center gap-2 font-medium text-brand-primary"><span className="h-3 w-3 rounded-full bg-brand-primary" aria-hidden="true" />Cuenta protegida</span><span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" /><span className="text-text-secondary">Última revisión: hoy</span>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-border bg-surface/45 p-5 sm:p-6">
              <div className="flex items-start gap-4"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><KeyRound size={30} aria-hidden="true" /></div><div className="min-w-0"><h2 className="text-lg font-bold">Autenticación en dos pasos</h2><span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-medium ${mfaEnabled ? 'bg-brand-primary/10 text-brand-primary' : 'bg-surface-elevated text-text-secondary'}`}>{mfaEnabled ? 'Configurada' : 'No configurada'}</span></div></div>
              <p className="mt-5 text-sm leading-6 text-text-secondary">Sumá una verificación al iniciar sesión.</p>
              {!mfaEnabled && !setupData && <button type="button" onClick={startSetup} disabled={loading} className={`${primaryButtonClass} mt-7 w-full`}>{loading ? <Loader size={17} decorative /> : null}{loading ? 'Preparando…' : 'Configurar 2FA'}</button>}
              {mfaEnabled && !showDisableMfa && !recoveryCodes && <button type="button" onClick={() => setShowDisableMfa(true)} className={`${secondaryButtonClass} mt-7 w-full`}>Administrar 2FA</button>}
            </section>

            <section className="rounded-xl border border-border bg-surface/45 p-5 sm:p-6">
              <div className="flex items-start gap-4"><Mail size={42} strokeWidth={1.7} className="shrink-0 text-brand-primary" aria-hidden="true" /><div className="min-w-0 flex-1"><h2 className="text-lg font-bold">Correo de acceso</h2><div className="mt-3 min-h-11 truncate rounded-lg border border-border bg-input-background px-4 py-3 text-sm font-medium">{user?.email}</div><p className="mt-3 text-sm leading-5 text-text-secondary">Usamos este correo para confirmar cambios importantes.</p></div></div>
              {!emailEditing && <button type="button" onClick={() => setEmailEditing(true)} className={`${secondaryButtonClass} mt-6 w-full`}>Cambiar correo</button>}
            </section>
          </div>

          {setupData && !mfaEnabled && (
            <section className="mt-4 rounded-xl border border-brand-primary/30 bg-surface/45 p-5 sm:p-6">
              <h2 className="text-lg font-bold">Configuración de 2FA</h2>
              <div className="mt-5 grid gap-7 md:grid-cols-[220px_minmax(0,1fr)]">
                <div><p className="text-sm leading-5 text-text-secondary">Escaneá este código con Google Authenticator, Aegis o Authy.</p><div className="mt-4 inline-flex rounded-xl bg-white p-3"><QRCodeSVG value={setupData.otpauthUrl} size={170} /></div><p className="mt-3 break-all rounded-lg border border-border bg-background p-2 font-mono text-xs text-text-secondary">{setupData.secret}</p></div>
                <form onSubmit={enableMfa} className="space-y-4"><p className="text-sm leading-6 text-text-secondary">Ingresá el código de 6 dígitos generado por tu aplicación para completar la configuración.</p><label className="block text-sm font-semibold">Código de autenticación<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" className={`${fieldClass} mt-2 text-center font-mono text-lg tracking-[0.35em]`} required /></label><div className="flex flex-col gap-2 sm:flex-row"><button type="submit" disabled={loading || mfaCode.length !== 6} className={`${primaryButtonClass} flex-1`}>{loading ? <Loader size={17} decorative /> : null}{loading ? 'Verificando…' : 'Verificar y activar'}</button><button type="button" onClick={() => { setSetupData(null); setMfaCode(''); }} className={secondaryButtonClass}>Cancelar</button></div></form>
              </div>
            </section>
          )}

          {showDisableMfa && mfaEnabled && !recoveryCodes && (
            <form onSubmit={disableMfa} className="mt-4 rounded-xl border border-border bg-surface/45 p-5 sm:p-6"><h2 className="text-lg font-bold">Administrar autenticación en dos pasos</h2><p className="mt-1 text-sm text-text-secondary">Confirmá tu identidad para desactivarla.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={`${fieldClass} mt-2`} required /></label><label className="text-sm font-semibold">Código de autenticación<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))} className={`${fieldClass} mt-2`} required /></label></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowDisableMfa(false)} className={secondaryButtonClass}>Cancelar</button><button type="submit" disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-5 text-sm font-semibold text-danger hover:bg-danger/20 disabled:opacity-50">{loading ? <Loader size={17} decorative /> : null}{loading ? 'Deshabilitando…' : 'Deshabilitar 2FA'}</button></div></form>
          )}

          {recoveryCodes && (
            <section className="mt-4 rounded-xl border border-warning/40 bg-warning/5 p-5 sm:p-6"><div className="flex items-start gap-3"><AlertTriangle size={24} className="shrink-0 text-warning" aria-hidden="true" /><div><h2 className="text-lg font-bold">Códigos de recuperación</h2><p className="mt-1 text-sm text-text-secondary">Guardalos en un lugar seguro. No volverán a mostrarse.</p></div></div><div className="my-5 grid grid-cols-2 gap-2 sm:grid-cols-3">{recoveryCodes.map((code) => <div key={code} className="select-all rounded-lg border border-border bg-background px-3 py-2 text-center font-mono text-sm">{code}</div>)}</div><button type="button" onClick={() => setRecoveryCodes(null)} className={`${secondaryButtonClass} w-full`}><CheckCircle2 size={17} className="mr-2" />Ya guardé mis códigos</button></section>
          )}

          {emailEditing && (
            <form id="email-change-form" onSubmit={updateEmail} className="mt-4 rounded-xl border border-border bg-surface/45 p-5 sm:p-6"><h2 className="text-lg font-bold">Cambiar correo de acceso</h2><p className="mt-1 text-sm leading-5 text-text-secondary">Confirmaremos el cambio en la dirección nueva y avisaremos al correo actual.</p>{user?.pending_email && <p className="mt-4 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">Hay un cambio pendiente a <strong>{user.pending_email}</strong>.</p>}<div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Nuevo correo electrónico<input type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="nuevo@correo.com" className={`${fieldClass} mt-2`} required /></label><label className="text-sm font-semibold">Contraseña actual<input type="password" autoComplete="current-password" value={emailChangePassword} onChange={(event) => setEmailChangePassword(event.target.value)} className={`${fieldClass} mt-2`} required /></label>{mfaEnabled && <label className="text-sm font-semibold sm:col-span-2">Código de autenticación<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={emailChangeMfaCode} onChange={(event) => setEmailChangeMfaCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" className={`${fieldClass} mt-2`} required /></label>}</div></form>
          )}

          <section className="mt-4 flex flex-col gap-5 rounded-xl border border-border bg-surface/45 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-center gap-4"><Monitor size={48} strokeWidth={1.7} className="shrink-0 text-brand-primary" aria-hidden="true" /><div><h2 className="text-lg font-bold">Sesiones activas</h2><p className="mt-1 text-sm text-text-secondary">Este navegador <span aria-hidden="true">·</span> <span className="inline-flex items-center gap-2 text-brand-primary"><span className="h-2.5 w-2.5 rounded-full bg-brand-primary" />Activa ahora</span></p></div></div><button type="button" onClick={closeOtherSessions} disabled={closingSessions} className={`${secondaryButtonClass} shrink-0`}>{closingSessions ? <Loader size={17} className="mr-2" decorative /> : null}{closingSessions ? 'Cerrando…' : 'Cerrar otras sesiones'}</button>
          </section>
        </div>

        <footer className="flex shrink-0 flex-col gap-4 border-t border-border bg-background px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2 text-xs text-text-secondary sm:text-sm"><Lock size={17} className="shrink-0" aria-hidden="true" /><span>Los cambios sensibles requieren tu contraseña y, si está activo, tu segundo factor.</span></div>
          <div className="flex shrink-0 gap-2"><button type="button" onClick={emailEditing ? () => { setEmailEditing(false); setNewEmail(''); setEmailChangePassword(''); setEmailChangeMfaCode(''); } : closeSecurity} className={secondaryButtonClass}>Cancelar</button><button type="submit" form="email-change-form" disabled={!canSaveEmail || updatingEmail} className={primaryButtonClass}>{updatingEmail ? <Loader size={17} decorative /> : null}{updatingEmail ? 'Guardando…' : 'Guardar cambios'}</button></div>
        </footer>
      </div>
    </div>
  );
}
