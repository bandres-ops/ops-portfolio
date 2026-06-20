import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import './LoginPage.css';

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    setLoading(true);
    try {
      await api.post('/api/auth/password-reset/confirm', {
        token,
        newPassword: password,
      });
      setSuccess(true);
      toast.success('Tu contraseña fue actualizada correctamente.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No pudimos restablecer la contraseña';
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
        <p className="login-subtitle">Creá una nueva contraseña segura</p>

        {success ? (
          <div className="reset-state">
            <h1 className="reset-title">Contraseña actualizada</h1>
            <p className="reset-text">
              Ya podés iniciar sesión con tu nueva contraseña. El enlace anterior quedó invalidado.
            </p>
            <button className="btn-primary login-btn" type="button" onClick={() => navigate('/login')}>
              Ir al login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="login-form">
            {!token ? (
              <div className="login-error">
                El enlace de recuperación no es válido. Pedí uno nuevo desde el login.
              </div>
            ) : (
              <>
                <div className="form-group">
                  <label htmlFor="password">Nueva contraseña</label>
                  <input
                    id="password"
                    type="password"
                    className="input-field"
                    placeholder="Al menos 8 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoFocus
                    minLength={8}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="confirmPassword">Confirmar contraseña</label>
                  <input
                    id="confirmPassword"
                    type="password"
                    className="input-field"
                    placeholder="Repetí la contraseña"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                </div>
              </>
            )}

            <p className="reset-helper">
              El enlace vence en 30 minutos y solo puede usarse una vez.
            </p>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="btn-primary login-btn" disabled={loading || !token}>
              {loading ? 'Actualizando...' : 'Actualizar contraseña'}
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
