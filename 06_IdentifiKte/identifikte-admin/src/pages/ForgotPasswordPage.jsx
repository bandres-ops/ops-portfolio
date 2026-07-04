import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { SEO } from '../components/ui/SEO';
import logo from '../assets/logo.svg';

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
    <div className="min-h-screen flex items-center justify-center bg-surface-overlay p-4 page-transition-enter">
      <SEO 
        title="Recuperar Contraseña" 
        description="Recupera el acceso a tu cuenta de IdentifiKte" 
        url={window.location.href} 
      />
      <Card className="w-full max-w-md glass-elevated">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-4">
            <img src={logo} alt="IdentifiKte Logo" className="w-16 h-16 drop-shadow-md" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">IdentifiKte</CardTitle>
          <p className="text-text-secondary text-sm mt-1">Recuperá el acceso en pocos pasos</p>
        </CardHeader>

        <CardContent>
          {submitted ? (
            <div className="flex flex-col items-center text-center mt-6 space-y-4">
              <div className="w-16 h-16 bg-semantic-success/10 text-semantic-success rounded-full flex items-center justify-center mb-2">
                <CheckCircle2 size={32} />
              </div>
              <h3 className="text-lg font-bold text-text-primary">Revisá tu correo</h3>
              <p className="text-sm text-text-secondary">
                Si el email ingresado existe en el sistema, vas a recibir un enlace temporal para
                crear una nueva contraseña.
              </p>
              <Link to="/login" className="w-full mt-4">
                <Button variant="primary" className="w-full">
                  Volver al login
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 mt-6">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium text-text-primary">
                  Email
                </label>
                <Input
                  id="email"
                  type="email"
                  placeholder="admin@tuevento.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <p className="text-xs text-text-tertiary">
                Te enviaremos un enlace temporal. No indicamos si la cuenta existe por seguridad.
              </p>

              {error && (
                <div className="flex items-center gap-2 p-3 text-sm text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-md">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" variant="primary" className="w-full" isLoading={loading}>
                Enviar enlace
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
