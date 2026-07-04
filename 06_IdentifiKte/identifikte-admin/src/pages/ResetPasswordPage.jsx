import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { SEO } from '../components/ui/SEO';
import logo from '../assets/logo.svg';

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
    <div className="min-h-screen flex items-center justify-center bg-surface-overlay p-4 page-transition-enter">
      <SEO 
        title="Restablecer Contraseña" 
        description="Establece tu nueva contraseña de IdentifiKte" 
        url={window.location.href} 
      />
      <Card className="w-full max-w-md glass-elevated">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-4">
            <img src={logo} alt="IdentifiKte Logo" className="w-16 h-16 drop-shadow-md" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">IdentifiKte</CardTitle>
          <p className="text-text-secondary text-sm mt-1">Creá una nueva contraseña segura</p>
        </CardHeader>

        <CardContent>
          {success ? (
            <div className="flex flex-col items-center text-center mt-6 space-y-4">
              <div className="w-16 h-16 bg-semantic-success/10 text-semantic-success rounded-full flex items-center justify-center mb-2">
                <CheckCircle2 size={32} />
              </div>
              <h3 className="text-lg font-bold text-text-primary">Contraseña actualizada</h3>
              <p className="text-sm text-text-secondary">
                Ya podés iniciar sesión con tu nueva contraseña. El enlace anterior quedó invalidado.
              </p>
              <Button variant="primary" className="w-full mt-4" onClick={() => navigate('/login')}>
                Ir al login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 mt-6">
              {!token ? (
                <div className="flex items-center gap-2 p-3 text-sm text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-md">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>El enlace de recuperación no es válido. Pedí uno nuevo desde el login.</span>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="password" className="text-sm font-medium text-text-primary">
                      Nueva contraseña
                    </label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Al menos 8 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoFocus
                      minLength={8}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="confirmPassword" className="text-sm font-medium text-text-primary">
                      Confirmar contraseña
                    </label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      placeholder="Repetí la contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={8}
                    />
                  </div>
                </>
              )}

              <p className="text-xs text-text-tertiary">
                El enlace vence en 30 minutos y solo puede usarse una vez.
              </p>

              {error && (
                <div className="flex items-center gap-2 p-3 text-sm text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-md">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" variant="primary" className="w-full" disabled={loading || !token} isLoading={loading}>
                Actualizar contraseña
              </Button>

              <div className="text-center mt-4">
                <Link className="text-sm font-medium text-brand-primary hover:text-brand-accent transition-colors" to="/login">
                  Volver al login
                </Link>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
