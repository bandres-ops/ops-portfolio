import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle } from 'lucide-react';
import api from '../services/api';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';

export default function CancelEmailChangePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('cancelling');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('El enlace de cancelación no es válido.');
      return;
    }
    api.post('/api/auth/profile/email/cancel', { token })
      .then(({ data }) => {
        setStatus('success');
        setMessage(data.message || 'El cambio de correo fue cancelado.');
      })
      .catch((error) => {
        setStatus('error');
        setMessage(error.response?.data?.error?.message || 'El enlace es inválido, expiró o ya fue utilizado.');
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-bg-app flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <BrandLogo className="mx-auto h-12 w-auto mb-8" />
        <h1 className="text-center text-3xl font-extrabold text-white">Seguridad de la cuenta</h1>
      </div>
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-bg-card py-8 px-4 shadow-xl sm:rounded-xl sm:px-10 border border-white/10 text-center">
          {status === 'cancelling' && <><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-primary mx-auto" /><p className="mt-4 text-text-muted">Cancelando el cambio de correo…</p></>}
          {status === 'success' && <><CheckCircle className="mx-auto h-12 w-12 text-semantic-success" /><h2 className="mt-4 text-lg font-medium text-white">Cambio cancelado</h2><p className="mt-2 text-text-muted">{message}</p></>}
          {status === 'error' && <><AlertCircle className="mx-auto h-12 w-12 text-semantic-error" /><h2 className="mt-4 text-lg font-medium text-white">No pudimos cancelar el cambio</h2><p className="mt-2 text-text-muted">{message}</p></>}
          {status !== 'cancelling' && <Button variant="primary" className="w-full mt-6" onClick={() => navigate('/login')}>Ir al inicio de sesión</Button>}
        </div>
      </div>
    </div>
  );
}
