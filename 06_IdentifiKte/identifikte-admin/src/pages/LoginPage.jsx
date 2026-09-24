import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UsersRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Loader } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import LegalModal from '../components/legal/LegalModal';

const BrandLockup = ({ className = '' }) => (
  <div className={`inline-flex items-center gap-3 ${className}`} aria-label="Identifikte">
    <img src="/identifikte-isotipo.svg" alt="" aria-hidden="true" className="h-14 w-14 object-contain" />
    <span className="text-[34px] font-bold tracking-[-0.045em] text-text-primary">Identifikte</span>
  </div>
);

const Benefit = ({ icon: Icon, title, children }) => (
  <div className="flex items-center gap-5">
    <span className="grid h-[78px] w-[78px] shrink-0 place-items-center rounded-xl border border-brand-primary/35 bg-background/20 text-brand-primary shadow-[inset_0_0_28px_rgba(18,201,129,0.04)]">
      <Icon size={34} strokeWidth={1.7} aria-hidden="true" />
    </span>
    <div>
      <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-text-primary">{title}</h3>
      <p className="mt-1 max-w-[300px] text-[16px] leading-6 text-text-secondary">{children}</p>
    </div>
  </div>
);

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

  const inputClass = 'h-16 w-full rounded-xl border border-border-strong bg-[#14191a] pl-16 pr-5 text-base text-text-primary outline-none transition-colors placeholder:text-text-muted hover:border-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';

  return (
    <main className="min-h-[100dvh] bg-[#0d1112] font-sans text-text-primary selection:bg-brand-primary/30 lg:grid lg:grid-cols-[minmax(540px,39%)_1fr]">
      <SEO title="Iniciar sesión | Identifikte" description="Ingresá a tu espacio de trabajo de Identifikte" url={window.location.href} />

      <aside className="relative hidden min-h-[100dvh] overflow-hidden border-r border-brand-primary/10 bg-[#073128] px-[clamp(52px,5.4vw,92px)] py-[clamp(54px,7vh,92px)] lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-55" aria-hidden="true">
          <svg viewBox="0 0 660 960" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
            <g fill="none" stroke="#1f8f72" strokeWidth="2" opacity=".28">
              <path d="M-40 64 164 134 350 94 548 156 710 114M-42 184 128 222 296 194 488 256 700 226M-20 340 164 292 334 354 520 308 690 370M-36 486 118 446 284 510 472 452 702 518M-10 626 174 574 342 646 514 588 684 646M-28 784 130 724 312 796 498 730 694 806" />
              <path d="M56-20 18 176 86 352 38 548 102 718 54 980M198-20 154 162 214 342 172 512 230 700 190 980M372-20 314 144 390 322 338 510 404 690 356 980M548-20 492 172 566 338 512 548 580 732 532 980" />
            </g>
            <g fill="none" stroke="#12c981" strokeLinecap="round">
              <path d="M-24 910C112 800 86 674 214 586S384 438 342 314 410 132 542-18" strokeWidth="4" opacity=".22" />
              <path d="M664 786C544 734 522 612 458 546S402 394 486 320 578 168 548 58" strokeWidth="3" opacity=".23" />
              <path d="M-20 180C106 216 208 174 286 108S420 34 520 74" strokeWidth="3" opacity=".17" />
            </g>
            <g fill="#12c981"><circle cx="214" cy="586" r="7" /><circle cx="342" cy="314" r="6" /><circle cx="486" cy="320" r="6" /><circle cx="458" cy="546" r="7" /><circle cx="548" cy="58" r="6" /></g>
          </svg>
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_14%_28%,rgba(18,201,129,0.14),transparent_34%),linear-gradient(180deg,rgba(4,31,26,0.05),rgba(3,26,22,0.42))]" aria-hidden="true" />

        <div className="relative z-10">
          <BrandLockup />
        </div>
        <div className="relative z-10 my-auto py-12">
          <h1 className="max-w-[470px] text-[clamp(40px,3.2vw,54px)] font-bold leading-[1.08] tracking-[-0.045em]">Tu operación,<br />en un solo lugar.</h1>
          <p className="mt-7 max-w-[450px] text-[21px] leading-8 text-text-secondary">Gestioná eventos, asistentes y accesos con claridad.</p>
          <div className="mt-10 space-y-8">
            <Benefit icon={CalendarDays} title="Eventos bajo control">Organizá, configurá y supervisá tus eventos en tiempo real.</Benefit>
            <Benefit icon={UsersRound} title="Asistentes siempre al día">Gestioná registros, acreditaciones y comunicaciones.</Benefit>
            <Benefit icon={ShieldCheck} title="Accesos más seguros">Controlá ingresos con trazabilidad y confianza.</Benefit>
          </div>
        </div>
        <div className="relative z-10 flex items-center gap-4 text-[11px] font-medium tracking-[0.34em] text-text-secondary"><span className="h-px w-9 bg-brand-primary" />EVENTOS QUE CONECTAN</div>
      </aside>

      <section className="flex min-h-[100dvh] items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-[640px] rounded-[22px] border border-border-strong bg-[#101617]/92 px-6 py-9 shadow-[0_28px_90px_rgba(0,0,0,0.34)] sm:px-12 sm:py-12 lg:px-14">
          <BrandLockup className="mb-10 justify-center lg:mb-11" />
          <header className="text-center">
            <h2 className="text-[38px] font-bold tracking-[-0.04em] sm:text-[42px]">Iniciar sesión</h2>
            <p className="mt-2 text-lg text-text-secondary">Ingresá a tu espacio de trabajo</p>
          </header>

          <form onSubmit={handleSubmit} className="mt-9 space-y-6">
            {!mfaChallengeToken ? <>
              <label htmlFor="email" className="block text-base font-semibold text-text-primary">Correo electrónico</label>
              <div className="relative -mt-3"><Mail size={22} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" /><input id="email" type="email" placeholder="tu@correo.com" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} required autoComplete="email" /></div>
              <label htmlFor="password" className="block text-base font-semibold text-text-primary">Contraseña</label>
              <div className="relative -mt-3"><LockKeyhole size={22} aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" /><input id="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} className={`${inputClass} pr-16`} required autoComplete="current-password" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? <EyeOff size={24} /> : <Eye size={24} />}</button></div>
            </> : <div className="rounded-xl border border-border bg-surface/45 p-5">
              <p className="text-center text-sm leading-6 text-text-secondary">{isRecoveryMode ? 'Ingresá un código de recuperación válido.' : 'Abrí tu aplicación de autenticación e ingresá el código de 6 dígitos.'}</p>
              <label htmlFor="mfaCode" className="mt-5 block text-center text-sm font-semibold text-text-primary">{isRecoveryMode ? 'Código de recuperación' : 'Código de autenticación'}</label>
              <input id="mfaCode" type="text" placeholder={isRecoveryMode ? 'Ej. a1b2c3d4' : '000000'} value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} className="mt-2 h-16 w-full rounded-xl border border-border-strong bg-[#14191a] px-5 text-center font-mono text-xl tracking-[0.24em] outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20" required autoComplete="one-time-code" />
              <button type="button" onClick={() => setIsRecoveryMode((recovery) => !recovery)} className="mt-4 w-full text-sm text-brand-primary hover:underline">{isRecoveryMode ? 'Usar código de autenticación' : 'Usar código de recuperación'}</button>
            </div>}

            {error ? <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-4 text-sm font-medium text-danger"><p>{typeof error === 'string' ? error : error.message}</p>{typeof error === 'object' && error.canResend ? <button type="button" onClick={handleResendVerification} disabled={loading} className="mt-2 font-bold text-brand-primary hover:underline">Reenviar correo de verificación</button> : null}</div> : null}

            <button type="submit" disabled={loading} className="flex h-16 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary text-lg font-bold text-text-on-brand transition-[filter,box-shadow] hover:brightness-110 hover:shadow-[0_0_22px_rgba(18,201,129,0.18)] disabled:cursor-not-allowed disabled:opacity-55">
              {loading ? <><Loader size={20} decorative className="text-text-on-brand" />{mfaChallengeToken ? 'Verificando…' : 'Ingresando…'}</> : (mfaChallengeToken ? 'Verificar' : 'Iniciar sesión')}
            </button>
          </form>

          <div className="mt-7 text-center"><Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded-lg px-3 text-base font-medium text-brand-primary hover:underline">¿Olvidaste tu contraseña?</Link></div>
          <div className="mt-8 flex items-center gap-5 text-sm text-text-secondary" aria-label="Acceso seguro"><span className="h-px flex-1 bg-border-strong" /><LockKeyhole size={18} aria-hidden="true" /><span>Acceso seguro para equipos de eventos</span><span className="h-px flex-1 bg-border-strong" /></div>

          <footer className="mt-9 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-text-muted lg:hidden"><button onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-brand-primary">Términos y condiciones</button><button onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-brand-primary">Política de privacidad</button></footer>
        </div>
      </section>

      <LegalModal isOpen={legalModal.isOpen} onClose={() => setLegalModal((current) => ({ ...current, isOpen: false }))} defaultTab={legalModal.tab} />
    </main>
  );
}
