import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, LockKeyhole, Mail } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { Loader } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import { useToast } from '../context/ToastContext';
import api from '../services/api';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/api/auth/password-reset/request', { email });
      setSubmitted(true);
      toast.success('Si el correo existe, te enviamos un enlace de recuperación.');
    } catch (requestError) {
      const message = requestError.response?.data?.error?.message || 'No pudimos procesar tu solicitud.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO title="Recuperar contraseña | Identifikte" description="Recuperá el acceso a tu espacio de trabajo de Identifikte" url={window.location.href} />
      <AuthShell title={submitted ? 'Revisá tu correo' : 'Recuperar contraseña'} description={submitted ? 'Te enviamos las instrucciones para continuar.' : 'Te enviaremos un enlace temporal y seguro.'}>
        {submitted ? <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><CheckCircle2 size={32} aria-hidden="true" /></span><p className="mx-auto mt-5 max-w-md text-base leading-7 text-text-secondary">Si <strong className="text-text-primary">{email}</strong> está registrado, vas a recibir un enlace para crear una nueva contraseña.</p><Link to="/login" className="mt-7 inline-flex h-14 w-full items-center justify-center rounded-xl bg-brand-primary text-base font-bold text-text-on-brand hover:brightness-110">Volver al inicio de sesión</Link></div> : <form onSubmit={handleSubmit} className="space-y-6"><label htmlFor="email" className="block text-base font-semibold text-text-primary">Correo electrónico</label><div className="relative -mt-3"><Mail size={22} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" /><input id="email" type="email" placeholder="tu@correo.com" value={email} onChange={(event) => setEmail(event.target.value)} className="h-16 w-full rounded-xl border border-border-strong bg-[#14191a] pl-16 pr-5 text-base text-text-primary outline-none placeholder:text-text-muted hover:border-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20" required autoFocus autoComplete="email" /></div>{error && <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-4 text-sm font-medium text-danger">{error}</div>}<button type="submit" disabled={loading} className="flex h-16 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary text-lg font-bold text-text-on-brand hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55">{loading && <Loader size={20} decorative />}{loading ? 'Enviando…' : 'Enviar enlace'}</button><Link to="/login" className="mx-auto flex min-h-11 w-fit items-center rounded-lg px-3 text-sm font-medium text-brand-primary hover:underline">Volver al inicio de sesión</Link></form>}
        <div className="mt-8 flex items-center gap-5 text-sm text-text-secondary"><span className="h-px flex-1 bg-border-strong" /><LockKeyhole size={18} aria-hidden="true" /><span>Enlace protegido y de un solo uso</span><span className="h-px flex-1 bg-border-strong" /></div>
      </AuthShell>
    </>
  );
}
