import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, LogIn, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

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
    <main className="login-screen">
      <div className="login-card-mobile">
        <div className="brand-mark">
          <Shield size={20} />
          <span>IdentifiKte Staff</span>
        </div>
        <h1>Acceso operativo</h1>
        <p>Diseñado para Android y uso rapido en puerta.</p>

        <form className="login-form-mobile" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              className="mobile-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@evento.com"
              autoComplete="email"
              required
            />
          </label>

          <label>
            Contraseña
            <input
              className="mobile-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          {error && <div className="inline-banner error">{error}</div>}

          <button className="primary-btn" type="submit" disabled={loading}>
            {loading ? <Loader2 size={16} className="spin" /> : <LogIn size={16} />}
            {loading ? 'Ingresando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
