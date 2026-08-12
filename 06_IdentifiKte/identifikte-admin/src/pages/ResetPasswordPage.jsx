import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { Loader2, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { SEO } from '../components/ui/SEO';

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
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
      const msg = err.response?.data?.error?.message || 'No pudimos restablecer la contraseña.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-surface-base font-sans selection:bg-brand-primary/30 text-text-primary">
      <SEO 
        title="Restablecer Contraseña | IdentifiKTe" 
        description="Establece tu nueva contraseña de IdentifiKTe" 
        url={window.location.href} 
      />

      {/* Panel Izquierdo (Branding - Oculto en Mobile) */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-surface-overlay border-r border-border-default relative overflow-hidden p-10 xl:p-16 z-0">
        <div className="absolute inset-0 z-[-1] opacity-20 pointer-events-none">
          <div className="absolute -top-[20%] -left-[10%] w-[70%] h-[70%] rounded-full bg-brand-primary blur-[120px]" />
          <div className="absolute top-[60%] -right-[20%] w-[60%] h-[60%] rounded-full bg-[#4C8DFF] blur-[120px]" />
        </div>
        
        <div className="absolute inset-0 bg-surface-overlay/80 backdrop-blur-3xl z-[-1]" />

        <div className="relative z-10 flex flex-col justify-center h-full">
          <img 
            src="/logo-identifikte.png" 
            alt="IdentifiKTe Logo" 
            className="w-[280px] md:w-[320px] h-auto object-contain mb-12 origin-left"
            style={{ filter: 'drop-shadow(0 8px 20px rgba(0, 0, 0, 0.22))' }}
          />
          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-text-primary leading-tight mb-4 max-w-md">
            Gestioná tus eventos, asistentes y operaciones desde un solo lugar.
          </h2>
          <p className="text-lg text-text-secondary max-w-sm">
            Plataforma integral para el control de accesos, métricas y finanzas.
          </p>
        </div>

        <div className="relative z-10 text-sm font-medium text-text-tertiary">
          © {new Date().getFullYear()} IdentifiKTe. Todos los derechos reservados.
        </div>
      </div>

      {/* Panel Derecho (Formulario) */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 lg:p-16 relative">
        <div className="w-full max-w-[420px] flex flex-col page-transition-enter">
          
          <div className="lg:hidden flex justify-center mb-10">
            <img 
              src="/logo-identifikte.png" 
              alt="IdentifiKTe Logo" 
              className="w-[220px] sm:w-[260px] h-auto object-contain"
              style={{ filter: 'drop-shadow(0 8px 20px rgba(0, 0, 0, 0.22))' }}
            />
          </div>

          <div className="mb-8">
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight mb-2">
              Nueva contraseña
            </h1>
            <p className="text-[15px] font-medium text-text-secondary">
              Creá una contraseña segura para tu cuenta.
            </p>
          </div>

          {success ? (
            <div className="flex flex-col items-center text-center mt-2 space-y-4">
              <div className="w-16 h-16 bg-semantic-success/10 text-semantic-success rounded-full flex items-center justify-center mb-2">
                <CheckCircle2 size={32} />
              </div>
              <h3 className="text-lg font-bold text-text-primary">Contraseña actualizada</h3>
              <p className="text-[15px] text-text-secondary">
                Ya podés iniciar sesión con tu nueva contraseña. El enlace anterior quedó invalidado.
              </p>
              <button 
                onClick={() => navigate('/login')}
                className="w-full h-12 mt-6 bg-brand-primary text-brand-black font-semibold text-[15px] rounded-[10px] hover:bg-[#1ee690] active:scale-[0.98] transition-all flex items-center justify-center"
              >
                Ir al inicio de sesión
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {!token ? (
                <div className="p-3 text-[13px] text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-lg font-medium">
                  El enlace de recuperación no es válido o está incompleto. Pedí uno nuevo.
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="password" className="block text-[13px] font-semibold text-text-secondary">
                      Nueva contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Al menos 8 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-12 bg-surface-input border border-border-input rounded-[10px] px-4 pr-12 text-[15px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors"
                        required
                        minLength={8}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 flex items-center pr-4 text-text-tertiary hover:text-text-primary transition-colors focus:outline-none"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="confirmPassword" className="block text-[13px] font-semibold text-text-secondary">
                      Confirmar contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Repetí la contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full h-12 bg-surface-input border border-border-input rounded-[10px] px-4 pr-12 text-[15px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors"
                        required
                        minLength={8}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute inset-y-0 right-0 flex items-center pr-4 text-text-tertiary hover:text-text-primary transition-colors focus:outline-none"
                      >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="p-3 text-[13px] text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-lg mt-2 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !token}
                className="w-full h-12 mt-2 bg-brand-primary text-brand-black font-semibold text-[15px] rounded-[10px] hover:bg-[#1ee690] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : null}
                Actualizar contraseña
              </button>

              <div className="mt-8 flex flex-col items-center gap-6">
                <Link 
                  to="/login" 
                  className="text-[14px] font-medium text-text-secondary hover:text-text-primary transition-colors focus-visible:outline-brand-primary rounded px-2 py-1"
                >
                  Volver al inicio de sesión
                </Link>
              </div>
            </form>
          )}

          <div className="mt-12 lg:hidden text-center">
            <p className="text-[12px] text-text-tertiary font-medium">
              IdentifiKTe · Gestión inteligente de eventos
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
