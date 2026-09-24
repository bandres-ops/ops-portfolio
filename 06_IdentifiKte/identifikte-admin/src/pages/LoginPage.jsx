import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { Loader } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import LegalModal from '../components/legal/LegalModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const inputClass = 'h-16 w-full rounded-xl border border-border-strong bg-[#14191a] pl-16 pr-5 text-base text-text-primary outline-none transition-colors placeholder:text-text-muted hover:border-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';

export default function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [legalModal, setLegalModal] = useState({ isOpen: false, tab: 'terms' });
  const [mfaChallengeToken, setMfaChallengeToken] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mfaChallengeToken) {
        const user = await verifyMfa(mfaChallengeToken, mfaCode, isRecoveryMode);
        toast[user.role === 'staff' ? 'info' : 'success'](user.role === 'staff' ? 'Ingresaste como Staff. Redirigiendo al escáner...' : 'Sesión iniciada correctamente.');
        return;
      }
      const result = await login(email, password);
      if (result.mfaRequired) {
        setMfaChallengeToken(result.challengeToken);
        toast.info('Ingresá tu código de autenticación.');
        return;
      }
      toast[result.role === 'staff' ? 'info' : 'success'](result.role === 'staff' ? 'Ingresaste como Staff. Redirigiendo al escáner...' : 'Sesión iniciada correctamente.');
    } catch (requestError) {
      const errorCode = requestError.response?.data?.error?.code;
      const message = requestError.response?.data?.error?.message || (requestError.request ? 'No pudimos conectarnos al servidor. Verificá tu conexión e intentá nuevamente.' : 'Correo o contraseña incorrectos. Verificá tus datos.');
      setError({ message, canResend: errorCode === 'EMAIL_NOT_VERIFIED' });
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      setLoading(true);
      const api = (await import('../services/api')).default;
      await api.post('/api/auth/email/resend', { email });
      toast.success('Se reenvió el enlace de verificación.');
      setError({ message: 'Revisá tu bandeja de entrada para verificar tu correo.', canResend: false });
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'No pudimos reenviar el correo.');
    } finally {
      setLoading(false);
    }
  };

  const title = mfaChallengeToken ? (isRecoveryMode ? 'Código de recuperación' : 'Verificación en dos pasos') : 'Iniciar sesión';
  const description = mfaChallengeToken ? (isRecoveryMode ? 'Ingresá uno de tus códigos guardados.' : 'Confirmá tu identidad para continuar.') : 'Ingresá a tu espacio de trabajo';

  return (
    <>
      <SEO title="Iniciar sesión | Identifikte" description="Ingresá a tu espacio de trabajo de Identifikte" url={window.location.href} />
      <AuthShell title={title} description={description}>
        <form onSubmit={handleSubmit} className="space-y-6">
          {!mfaChallengeToken ? <>
            <label htmlFor="email" className="block text-base font-semibold text-text-primary">Correo electrónico</label>
            <div className="relative -mt-3"><Mail size={22} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" /><input id="email" type="email" placeholder="tu@correo.com" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} required autoComplete="email" /></div>
            <label htmlFor="password" className="block text-base font-semibold text-text-primary">Contraseña</label>
            <div className="relative -mt-3"><LockKeyhole size={22} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" /><input id="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} className={`${inputClass} pr-16`} required autoComplete="current-password" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? <EyeOff size={24} /> : <Eye size={24} />}</button></div>
          </> : <div className="rounded-xl border border-brand-primary/25 bg-brand-primary/[0.045] p-5">
            <label htmlFor="mfaCode" className="block text-center text-sm font-semibold text-text-primary">{isRecoveryMode ? 'Código de recuperación' : 'Código de autenticación'}</label>
            <input id="mfaCode" type="text" placeholder={isRecoveryMode ? 'Ej. a1b2c3d4' : '000000'} value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} className="mt-3 h-16 w-full rounded-xl border border-border-strong bg-[#14191a] px-5 text-center font-mono text-xl tracking-[0.24em] outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20" required autoComplete="one-time-code" />
            <button type="button" onClick={() => { setIsRecoveryMode((recovery) => !recovery); setMfaCode(''); }} className="mt-4 min-h-11 w-full rounded-lg px-3 text-sm font-medium text-brand-primary hover:bg-brand-primary/5 hover:underline">{isRecoveryMode ? 'Usar código de autenticación' : 'Usar código de recuperación'}</button>
          </div>}

          {error && <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-4 text-sm font-medium text-danger"><p>{typeof error === 'string' ? error : error.message}</p>{typeof error === 'object' && error.canResend ? <button type="button" onClick={handleResendVerification} disabled={loading} className="mt-2 font-bold text-brand-primary hover:underline">Reenviar correo de verificación</button> : null}</div>}

          <button type="submit" disabled={loading} className="flex h-16 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary text-lg font-bold text-text-on-brand transition-[filter,box-shadow] hover:brightness-110 hover:shadow-[0_0_22px_rgba(18,201,129,0.18)] disabled:cursor-not-allowed disabled:opacity-55">{loading ? <><Loader size={20} decorative />{mfaChallengeToken ? 'Verificando…' : 'Ingresando…'}</> : (mfaChallengeToken ? 'Verificar' : 'Iniciar sesión')}</button>
        </form>

        {!mfaChallengeToken && <div className="mt-7 text-center"><Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded-lg px-3 text-base font-medium text-brand-primary hover:underline">¿Olvidaste tu contraseña?</Link></div>}
        <div className="mt-8 flex items-center gap-5 text-sm text-text-secondary" aria-label="Acceso seguro"><span className="h-px flex-1 bg-border-strong" /><LockKeyhole size={18} aria-hidden="true" /><span>Acceso seguro para equipos de eventos</span><span className="h-px flex-1 bg-border-strong" /></div>
        <footer className="mt-9 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-text-muted lg:hidden"><button onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-brand-primary">Términos y condiciones</button><button onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-brand-primary">Política de privacidad</button></footer>
      </AuthShell>
      <LegalModal isOpen={legalModal.isOpen} onClose={() => setLegalModal((current) => ({ ...current, isOpen: false }))} defaultTab={legalModal.tab} />
    </>
  );
}
