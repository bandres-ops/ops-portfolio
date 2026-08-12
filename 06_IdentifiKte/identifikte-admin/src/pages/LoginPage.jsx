import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import { SEO } from '../components/ui/SEO';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      
      if (user.role === 'staff') {
        toast.info('Ingresaste como Staff. Redirigiendo al escáner...');
      } else {
        toast.success('Sesión iniciada correctamente.');
      }
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Correo o contraseña incorrectos. Por favor, verificá tus datos.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-surface-base font-sans selection:bg-brand-primary/30 text-text-primary">
      <SEO 
        title="Iniciar Sesión | IdentifiKTe" 
        description="Ingresá a tu espacio de trabajo de IdentifiKTe" 
        url={window.location.href} 
      />

      {/* Panel Izquierdo (Branding - Oculto en Mobile) */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-surface-overlay border-r border-border-default relative overflow-hidden p-10 xl:p-16 z-0">
        
        {/* Fondo abstracto muy sutil */}
        <div className="absolute inset-0 z-[-1] opacity-20 pointer-events-none">
          <div className="absolute -top-[20%] -left-[10%] w-[70%] h-[70%] rounded-full bg-brand-primary blur-[120px]" />
          <div className="absolute top-[60%] -right-[20%] w-[60%] h-[60%] rounded-full bg-[#4C8DFF] blur-[120px]" />
        </div>
        
        <div className="absolute inset-0 bg-surface-overlay/80 backdrop-blur-3xl z-[-1]" />

        <div className="relative z-10 flex flex-col justify-center h-full">
          <img 
            src="/logo-identifikte.png" 
            alt="IdentifiKTe Logo" 
            className="w-32 h-32 md:w-40 md:h-40 rounded-full object-cover shadow-2xl mb-8 origin-left border border-white/10 bg-[#111] p-1"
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
          
          {/* Logo en Mobile */}
          <div className="lg:hidden flex justify-center mb-10">
            <img 
              src="/logo-identifikte.png" 
              alt="IdentifiKTe Logo" 
              className="w-24 h-24 rounded-full object-cover shadow-2xl border border-white/10 bg-[#111] p-1"
            />
          </div>

          <div className="mb-8">
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight mb-2">
              Iniciar sesión
            </h1>
            <p className="text-[15px] font-medium text-text-secondary">
              Ingresá a tu espacio de trabajo
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-[13px] font-semibold text-text-secondary">
                Correo electrónico
              </label>
              <input
                id="email"
                type="email"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-12 bg-surface-input border border-border-input rounded-[10px] px-4 text-[15px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors"
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-[13px] font-semibold text-text-secondary">
                  Contraseña
                </label>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-12 bg-surface-input border border-border-input rounded-[10px] px-4 pr-12 text-[15px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-4 text-text-tertiary hover:text-text-primary transition-colors focus:outline-none"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 text-[13px] text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-lg mt-2 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 mt-2 bg-brand-primary text-brand-black font-semibold text-[15px] rounded-[10px] hover:bg-[#1ee690] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : null}
              Iniciar sesión
            </button>
          </form>

          <div className="mt-8 flex flex-col items-center gap-6">
            <Link 
              to="/forgot-password" 
              className="text-[14px] font-medium text-text-secondary hover:text-text-primary transition-colors focus-visible:outline-brand-primary rounded px-2 py-1"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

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
