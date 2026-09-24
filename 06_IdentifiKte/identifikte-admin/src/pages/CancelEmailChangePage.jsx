import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import AuthShell from '../components/auth/AuthShell';
import { LoadingState } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import api from '../services/api';

export default function CancelEmailChangePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('cancelling');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) { setStatus('error'); setMessage('El enlace de cancelación no es válido.'); return; }
    api.post('/api/auth/profile/email/cancel', { token })
      .then(({ data }) => { setStatus('success'); setMessage(data.message || 'El cambio de correo fue cancelado.'); })
      .catch((error) => { setStatus('error'); setMessage(error.response?.data?.error?.message || 'El enlace es inválido, expiró o ya fue utilizado.'); });
  }, [token]);

  const title = status === 'cancelling' ? 'Protegiendo tu cuenta' : status === 'success' ? 'Cambio cancelado' : 'No pudimos cancelarlo';
  const description = status === 'cancelling' ? 'Estamos verificando el enlace de seguridad.' : status === 'success' ? 'Tu correo de acceso no fue modificado.' : 'Revisá el estado de tu cuenta antes de continuar.';

  return (
    <>
      <SEO title="Seguridad de la cuenta | Identifikte" description="Cancelá un cambio de correo en Identifikte" url={window.location.href} />
      <AuthShell title={title} description={description}>
        {status === 'cancelling' && <LoadingState message="Cancelando el cambio…" detail="No cierres esta ventana." size="lg" prominent />}
        {status === 'success' && <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-primary/10 text-brand-primary"><CheckCircle2 size={33} aria-hidden="true" /></span><p className="mt-5 text-base leading-7 text-text-secondary">{message}</p></div>}
        {status === 'error' && <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-danger/10 text-danger"><AlertCircle size={33} aria-hidden="true" /></span><p className="mt-5 text-base leading-7 text-text-secondary">{message}</p></div>}
        {status !== 'cancelling' && <button type="button" onClick={() => navigate('/login')} className={`mt-7 h-14 w-full rounded-xl text-base font-bold ${status === 'success' ? 'bg-brand-primary text-text-on-brand hover:brightness-110' : 'border border-border-strong text-text-primary hover:bg-surface-hover'}`}>Ir al inicio de sesión</button>}
        <div className="mt-8 flex items-center gap-5 text-sm text-text-secondary"><span className="h-px flex-1 bg-border-strong" /><ShieldCheck size={18} aria-hidden="true" /><span>Protección de cuenta</span><span className="h-px flex-1 bg-border-strong" /></div>
      </AuthShell>
    </>
  );
}
