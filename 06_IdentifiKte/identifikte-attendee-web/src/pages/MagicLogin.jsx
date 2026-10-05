import { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AUTH_STATUS } from '../context/authStatus';
import { Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Button } from '../components/ui/Button';

export default function MagicLogin() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const { completeMagicLogin, status } = useAuth();
  const attemptRef = useRef(false);

  useEffect(() => {
    if (attemptRef.current) return;
    if (status === AUTH_STATUS.INITIALIZING) return;
    attemptRef.current = true;

    const params = new URLSearchParams(location.search);
    const token = params.get('token');

    if (!token) {
      setError('Enlace inválido o incompleto.');
      setLoading(false);
      return;
    }

    const verifyMagicLink = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/attendee/auth/magic-login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          credentials: 'include',
          body: JSON.stringify({ token })
        });

        const data = await response.json();

        if (response.ok && data.success && data.data?.accessToken) {
          await completeMagicLogin(data.data.accessToken);
          navigate('/wallet', { replace: true });
        } else if (response.ok && data.success) {
          setError('El enlace no pudo iniciar una sesión válida.');
        } else {
          setError(data.error?.message || data.message || 'El enlace mágico ha expirado o es inválido.');
        }
      } catch {
        setError('Error de conexión al verificar el enlace mágico.');
      } finally {
        setLoading(false);
      }
    };

    verifyMagicLink();
  }, [location, completeMagicLogin, navigate, status]);

  return (
    <MobileShell>
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
        {loading ? (
          <div className="flex flex-col items-center gap-6 animate-in fade-in duration-500">
            <div className="relative">
              <div className="absolute inset-0 bg-brand-primary/20 rounded-full blur-xl animate-pulse"></div>
              <div className="p-4 bg-surface rounded-full relative z-10 shadow-xl border border-brand-primary/30">
                <Sparkles size={40} className="text-brand-primary animate-pulse" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary mb-2">Iniciando sesión mágicamente...</h2>
              <p className="text-text-secondary text-sm">Abriendo tus entradas</p>
            </div>
            <Loader2 size={24} className="animate-spin text-brand-primary mt-4" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-6 animate-in fade-in zoom-in duration-300">
            <div className="p-4 bg-semantic-error/10 rounded-full">
              <AlertCircle size={48} className="text-danger" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary mb-2">Ups, algo falló</h2>
              <p className="text-text-secondary">{error}</p>
              <p className="text-text-muted text-sm mt-4">Los enlaces mágicos expiran por tu seguridad.</p>
            </div>
            <Button onClick={() => navigate('/login')} className="mt-4 w-full h-12 text-base rounded-xl">
              Ir al Login Tradicional
            </Button>
          </div>
        ) : null}
      </div>
    </MobileShell>
  );
}
