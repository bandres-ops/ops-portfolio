import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { getLandingRoute } from '../utils/access';
import './LoginPage.css';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success('Bienvenido! Sesion iniciada correctamente.');
      navigate(getLandingRoute(user));
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Error al iniciar sesion';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-bg">
      <div className="login-card">
        <div className="login-logo">
          <span className="login-logo-k">K</span>
          <span>IdentifiKte</span>
        </div>
        <p className="login-subtitle">Gestion profesional de eventos</p>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input-field"
              placeholder="admin@tuevento.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">Contrasena</label>
            <input
              id="password"
              type="password"
              className="input-field"
              placeholder="********"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <div className="login-error">{error}</div>}

          <button
            id="btn-login"
            type="submit"
            className="btn-primary login-btn"
            disabled={loading}
          >
            {loading ? 'Ingresando...' : 'Acceder'}
          </button>
        </form>

        <Link className="login-forgot" to="/forgot-password">
          Olvidaste tu contrasena?
        </Link>
      </div>
    </div>
  );
}
