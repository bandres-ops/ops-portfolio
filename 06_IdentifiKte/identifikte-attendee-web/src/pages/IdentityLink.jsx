import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { AUTH_STATUS } from '../context/authStatus';
import { confirmIdentityLink } from '../services/attendeeService';

export default function IdentityLink() {
  const { status } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState('Verificando el enlace…');

  useEffect(() => {
    if (status === AUTH_STATUS.INITIALIZING) return;
    if (status !== AUTH_STATUS.AUTHENTICATED) {
      setMessage('Inicia sesión en la cuenta que solicitó el vínculo y vuelve a abrir este enlace.');
      return;
    }
    const token = new URLSearchParams(location.search).get('token');
    if (!token) {
      setMessage('El enlace es inválido o está incompleto.');
      return;
    }
    let active = true;
    confirmIdentityLink(token)
      .then(() => { if (active) navigate('/cards', { replace: true }); })
      .catch(() => { if (active) setMessage('El enlace es inválido, expiró o el perfil ya no está disponible.'); });
    return () => { active = false; };
  }, [status, location.search, navigate]);

  return <MobileShell><main className="mx-auto max-w-md py-12 text-center"><h1 className="text-2xl font-bold">Vínculo de perfil</h1><p role="status" className="mt-4 text-text-secondary">{message}</p>{status !== AUTH_STATUS.AUTHENTICATED && status !== AUTH_STATUS.INITIALIZING && <Link className="mt-6 inline-block text-brand-primary" to="/login">Iniciar sesión</Link>}</main></MobileShell>;
}
