import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { Loader } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import { useToast } from '../context/ToastContext';
import api from '../services/api';

const passwordClass = 'h-16 w-full rounded-xl border border-border-strong bg-[#14191a] pl-16 pr-16 text-base text-text-primary outline-none placeholder:text-text-muted hover:border-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) { setError('Las contraseñas no coinciden.'); return; }
    setLoading(true);
    try {
      await api.post('/api/auth/password-reset/confirm', { token, newPassword: password });
      setSuccess(true);
      toast.success('Tu contraseña fue actualizada correctamente.');
    } catch (requestError) {
      const message = requestError.response?.data?.error?.message || 'No pudimos restablecer la contraseña.';
      setError(message);
      toast.error(message);
    } finally { setLoading(false); }
  };

  return (
    <>
      <SEO title="Nueva contraseña | Identifikte" description="Creá una nueva contraseña para tu cuenta de Identifikte" url={window.location.href} />
      <AuthShell title={success ? 'Contraseña actualizada' : 'Nueva contraseña'} description={success ? 'Tu acceso quedó protegido con la nueva contraseña.' : 'Creá una contraseña segura para tu cuenta.'}>
        {success ? <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><CheckCircle2 size={32} aria-hidden="true" /></span><p className="mt-5 text-base leading-7 text-text-secondary">Ya podés ingresar con tu nueva contraseña. El enlace anterior quedó invalidado.</p><button type="button" onClick={() => navigate('/login')} className="mt-7 h-14 w-full rounded-xl bg-brand-primary text-base font-bold text-text-on-brand hover:brightness-110">Ir al inicio de sesión</button></div> : <form onSubmit={handleSubmit} className="space-y-6">{!token && <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-4 text-sm font-medium text-danger">El enlace de recuperación no es válido o está incompleto. Pedí uno nuevo.</div>}{token && <><label htmlFor="password" className="block text-base font-semibold">Nueva contraseña</label><div className="relative -mt-3"><KeyRound size={22} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" /><input id="password" type={showPassword ? 'text' : 'password'} placeholder="Al menos 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} className={passwordClass} required minLength={8} autoFocus autoComplete="new-password" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-lg text-text-secondary hover:bg-surface-hover" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? <EyeOff size={22} /> : <Eye size={22} />}</button></div><label htmlFor="confirmPassword" className="block text-base font-semibold">Confirmar contraseña</label><div className="relative -mt-3"><LockKeyhole size={22} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" /><input id="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} placeholder="Repetí la contraseña" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={passwordClass} required minLength={8} autoComplete="new-password" /><button type="button" onClick={() => setShowConfirmPassword((value) => !value)} className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-lg text-text-secondary hover:bg-surface-hover" aria-label={showConfirmPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showConfirmPassword ? <EyeOff size={22} /> : <Eye size={22} />}</button></div></>}{error && <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-4 text-sm font-medium text-danger">{error}</div>}<button type="submit" disabled={loading || !token} className="flex h-16 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary text-lg font-bold text-text-on-brand hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55">{loading && <Loader size={20} decorative />}{loading ? 'Actualizando…' : 'Actualizar contraseña'}</button><Link to="/login" className="mx-auto flex min-h-11 w-fit items-center rounded-lg px-3 text-sm font-medium text-brand-primary hover:underline">Volver al inicio de sesión</Link></form>}
      </AuthShell>
    </>
  );
}
