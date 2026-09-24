import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, MailCheck } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { LoadingState } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import api from '../services/api';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('verifying');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) { setStatus('error'); setErrorMessage('El enlace de verificación no es válido.'); return; }
    api.post('/api/auth/email/verify', { token })
      .then(() => setStatus('success'))
      .catch((error) => { setStatus('error'); setErrorMessage(error.response?.data?.error?.message || error.response?.data?.message || 'No pudimos verificar el correo.'); });
  }, [token]);

  const title = status === 'verifying' ? 'Verificando tu correo' : status === 'success' ? 'Correo verificado' : 'No pudimos verificarlo';
  const description = status === 'verifying' ? 'Estamos validando tu enlace de seguridad.' : status === 'success' ? 'Tu cuenta ya está lista para continuar.' : 'El enlace puede haber vencido o ya fue utilizado.';

  return (
    <>
      <SEO title="Verificar correo | Identifikte" description="Verificá tu correo de acceso a Identifikte" url={window.location.href} />
      <AuthShell title={title} description={description}>
        {status === 'verifying' && <LoadingState message="Verificando correo…" detail="Esto puede tardar unos segundos." size="lg" prominent />}
        {status === 'success' && <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><CheckCircle2 size={33} aria-hidden="true" /></span><p className="mt-5 text-base leading-7 text-text-secondary">Confirmamos tu dirección correctamente. Ya podés iniciar sesión con tu cuenta.</p><button type="button" onClick={() => navigate('/login')} className="mt-7 h-14 w-full rounded-xl bg-brand-primary text-base font-bold text-text-on-brand hover:brightness-110">Ir al inicio de sesión</button></div>}
        {status === 'error' && <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-danger/10 text-danger"><AlertCircle size={33} aria-hidden="true" /></span><p className="mt-5 text-base leading-7 text-text-secondary">{errorMessage}</p><button type="button" onClick={() => navigate('/login')} className="mt-7 h-14 w-full rounded-xl border border-border-strong text-base font-semibold text-text-primary hover:bg-surface-hover">Volver al inicio de sesión</button></div>}
        <div className="mt-8 flex items-center gap-5 text-sm text-text-secondary"><span className="h-px flex-1 bg-border-strong" /><MailCheck size={18} aria-hidden="true" /><span>Verificación segura</span><span className="h-px flex-1 bg-border-strong" /></div>
      </AuthShell>
    </>
  );
}
