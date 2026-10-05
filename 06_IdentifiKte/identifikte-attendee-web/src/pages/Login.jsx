import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { HelpBlock } from '../components/ui/HelpBlock';
import { SEO } from '../components/ui/SEO';
import { getOfflineTickets } from '../services/offlineWalletStore';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offlineAvailable, setOfflineAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    getOfflineTickets().then((tickets) => {
      if (active) setOfflineAvailable(tickets.length > 0);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-6 flex flex-col justify-center bg-background">
      <SEO 
        title="Iniciar Sesión" 
        description="Ingresa para ver tus entradas" 
        url={window.location.href} 
      />
      <div className="w-full max-w-sm mx-auto">
        <h1 className="text-3xl font-bold text-text-primary mb-2">Bienvenido</h1>
        <p className="text-text-secondary mb-8">Ingresa para ver tus entradas.</p>

        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <Input 
            label="Email"
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@email.com" 
            required
            disabled={loading}
          />
          <Input 
            label="Contraseña"
            type="password" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••" 
            required
            disabled={loading}
          />

          <div className="flex justify-end -mt-2">
            <Link to="/forgot-password" className="text-sm font-medium text-brand-primary hover:text-brand-primary-hover transition-colors">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          
          {error && (
            <div className="p-3 mt-2 bg-semantic-error/10 border border-semantic-error/20 text-danger rounded-xl text-sm font-medium">
              {error}
            </div>
          )}

          <Button 
            type="submit" 
            disabled={loading} 
            className="w-full mt-4 h-12 text-base rounded-xl"
            icon={loading ? Loader2 : null}
            iconClassName={loading ? "animate-spin" : ""}
          >
            {loading ? 'Ingresando...' : 'Ingresar'}
          </Button>
        </form>



        <p className="text-center mt-8 text-text-secondary font-medium">
          ¿No tienes cuenta? <Link to="/registro" className="text-brand-primary hover:text-brand-secondary transition-colors ml-1">Regístrate</Link>
        </p>

        <HelpBlock />
        {offlineAvailable && (
          <p className="mt-5 text-center">
            <Link to="/wallet/offline" className="text-sm font-medium text-brand-primary">Mostrar entradas guardadas sin conexión</Link>
          </p>
        )}
      </div>
    </div>
  );
}
