import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import logo from '../assets/logo.svg';

export default function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await login(email, password);
      if (user.role !== 'staff') {
        await logout();
        throw new Error('Esta aplicacion solo esta disponible para staff.');
      }

      toast.success('Sesion iniciada correctamente.');
      navigate(`/event/${user.eventId}`);
    } catch (err) {
      const message = err.response?.data?.error?.message || err.message || 'No pudimos iniciar sesion.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-surface-base flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center justify-center mb-8">
          <img src={logo} alt="IdentifiKte Logo" className="w-16 h-16 mb-2 drop-shadow-md" />
          <span className="text-2xl font-bold tracking-tight">Staff</span>
        </div>
        
        <h1 className="text-3xl font-bold text-center mb-2">Acceso Operativo</h1>
        <p className="text-center text-text-secondary mb-8 text-base">Operación bajo estrés • Android</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <label className="flex flex-col gap-2 text-base font-semibold">
            Email
            <input
              className="w-full bg-surface-elevated border border-border-default rounded-xl p-4 text-lg focus:outline-none focus:ring-2 focus:ring-brand-primary transition-all"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@evento.com"
              autoComplete="email"
              required
            />
          </label>

          <label className="flex flex-col gap-2 text-base font-semibold">
            Contraseña
            <input
              className="w-full bg-surface-elevated border border-border-default rounded-xl p-4 text-lg focus:outline-none focus:ring-2 focus:ring-brand-primary transition-all"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          {error && <div className="bg-semantic-error/10 text-semantic-error border border-semantic-error/20 p-4 rounded-xl text-base">{error}</div>}

          <button 
            className="mt-4 w-full bg-brand-primary text-text-inverse p-4 text-lg font-bold rounded-2xl flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
            type="submit" 
            disabled={loading}
          >
            {loading ? <Loader2 size={24} className="animate-spin" /> : <LogIn size={24} />}
            {loading ? 'Ingresando...' : 'Entrar al Sistema'}
          </button>
        </form>
      </div>
    </main>
  );
}
