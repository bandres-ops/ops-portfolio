import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import './LoginPage.css';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await api.post('/api/auth/password-reset/request', { email });
      setSubmitted(true);
      toast.success('Si el email existe, te enviamos un enlace de recuperación.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No pudimos procesar tu solicitud';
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
        <p className="login-subtitle">Recuperá el acceso al panel en pocos pasos</p>

        {submitted ? (
          <div className="reset-state">
            <h1 className="reset-title">Revisá tu correo</h1>
            <p className="reset-text">
              Si el email ingresado existe en el sistema, vas a recibir un enlace temporal para
              crear una nueva contraseña.
            </p>
            <Link className="btn-primary login-btn" to="/login">
              Volver al login
            </Link>
          </div>
        ) : (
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

            <p className="reset-helper">
              Te enviaremos un enlace temporal. No indicamos si la cuenta existe.
            </p>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="btn-primary login-btn" disabled={loading}>
              {loading ? 'Enviando...' : 'Enviar enlace'}
            </button>

            <Link className="login-back-link" to="/login">
              Volver al login
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
