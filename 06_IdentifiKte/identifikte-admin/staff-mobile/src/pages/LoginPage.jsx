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
      <div className="login-card-mobile" style={{ padding: '0', background: 'transparent', border: 'none', boxShadow: 'none' }}>
        <div className="brand-mark" style={{ justifyContent: 'center', marginBottom: '32px' }}>
          <Shield size={32} color="var(--primary)" />
          <span style={{ fontSize: '24px', fontWeight: 800 }}>Staff</span>
        </div>
        
        <h1 style={{ fontSize: '32px', textAlign: 'center', marginBottom: '8px' }}>Acceso Operativo</h1>
        <p style={{ textAlign: 'center', color: 'var(--text-soft)', marginBottom: '40px', fontSize: '16px' }}>Operación bajo estrés • Android</p>

        <form className="login-form-mobile" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '16px', fontWeight: 600 }}>
            Email
            <input
              className="mobile-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@evento.com"
              autoComplete="email"
              required
              style={{ padding: '20px', fontSize: '18px', borderRadius: '20px' }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '16px', fontWeight: 600 }}>
            Contraseña
            <input
              className="mobile-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
              style={{ padding: '20px', fontSize: '18px', borderRadius: '20px' }}
            />
          </label>

          {error && <div className="inline-banner error" style={{ padding: '16px', borderRadius: '16px', fontSize: '16px' }}>{error}</div>}

          <button className="primary-btn" type="submit" disabled={loading} style={{ marginTop: '16px', padding: '24px', fontSize: '20px', borderRadius: '24px' }}>
            {loading ? <Loader2 size={24} className="spin" /> : <LogIn size={24} />}
            {loading ? 'Ingresando...' : 'Entrar al Sistema'}
          </button>
        </form>
      </div>
    </main>
  );
}
