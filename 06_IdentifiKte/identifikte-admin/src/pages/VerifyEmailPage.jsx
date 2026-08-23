import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle } from 'lucide-react';
import api from '../services/api';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/ui/BrandLogo';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [status, setStatus] = useState('verifying'); // verifying, success, error
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage('Token no proporcionado.');
      return;
    }

    const verify = async () => {
      try {
        await api.post('/api/auth/email/verify', { token });
        setStatus('success');
      } catch (err) {
        setStatus('error');
        setErrorMessage(err.response?.data?.message || 'Error al verificar el correo.');
      }
    };

    verify();
  }, [token]);

  return (
    <div className="min-h-screen bg-bg-app flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <BrandLogo className="mx-auto h-12 w-auto mb-8" />
        <h2 className="text-center text-3xl font-extrabold text-white">
          Verificación de Correo
        </h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-bg-card py-8 px-4 shadow-xl sm:rounded-xl sm:px-10 border border-white/10">
          
          {status === 'verifying' && (
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-primary mx-auto"></div>
              <p className="mt-4 text-text-muted">Verificando tu correo electrónico...</p>
            </div>
          )}

          {status === 'success' && (
            <div className="text-center">
              <CheckCircle className="mx-auto h-12 w-12 text-semantic-success" />
              <h3 className="mt-4 text-lg font-medium text-white">¡Correo verificado!</h3>
              <p className="mt-2 text-text-muted">
                Tu correo electrónico ha sido verificado exitosamente.
              </p>
              <div className="mt-6">
                <Button variant="primary" className="w-full" onClick={() => navigate('/login')}>
                  Ir al Inicio de Sesión
                </Button>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="text-center">
              <AlertCircle className="mx-auto h-12 w-12 text-semantic-error" />
              <h3 className="mt-4 text-lg font-medium text-white">Error en la verificación</h3>
              <p className="mt-2 text-text-muted">{errorMessage}</p>
              <div className="mt-6">
                <Button variant="secondary" className="w-full" onClick={() => navigate('/login')}>
                  Volver
                </Button>
              </div>
            </div>
          )}
          
        </div>
      </div>
    </div>
  );
}
