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
    <div className="min-h-screen flex bg-[#151719] font-sans selection:bg-[#00E887]/30 text-[#F4F6F5]">
      <SEO 
        title="Iniciar Sesión | IdentifiKTe" 
        description="Ingresá a tu espacio de trabajo de IdentifiKTe" 
        url={window.location.href} 
      />

      {/* Panel Izquierdo (Branding - Oculto en Mobile) */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-[#102A25] border-r border-[#303538] relative overflow-hidden px-16 xl:px-24 py-12 z-0">
        
        {/* Fondo abstracto (Patrón de nodos/conexiones sutil) */}
        <div className="absolute inset-0 z-[-1] opacity-30 pointer-events-none"
             style={{
               backgroundImage: `radial-gradient(circle at 2px 2px, rgba(0, 232, 135, 0.15) 1px, transparent 0)`,
               backgroundSize: '40px 40px'
             }}>
          <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-b from-transparent to-[#102A25] via-[#102A25]/80" />
          <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-r from-transparent to-[#102A25] via-[#102A25]/80" />
          <div className="absolute -top-[20%] -left-[10%] w-[70%] h-[70%] rounded-full bg-[#063C2D] blur-[120px]" />
          <div className="absolute top-[60%] -right-[20%] w-[60%] h-[60%] rounded-full bg-[#063C2D] blur-[120px]" />
        </div>

        <div className="relative z-10 flex flex-col justify-start pt-[15%] 2xl:pt-[20%] h-full">
          <img 
            src="/logo-identifikte.png" 
            alt="IdentifiKTe Logo" 
            className="w-[320px] md:w-[400px] lg:w-[460px] h-auto object-contain mb-12 origin-left"
            style={{ filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.8))' }}
          />
          <h2 className="text-[32px] xl:text-[36px] font-bold tracking-tight text-[#F4F6F5] leading-snug mb-4 max-w-[480px]">
            Gestioná tus eventos y operaciones desde un solo lugar.
          </h2>
          <p className="text-[16px] text-[#929A9D] max-w-[440px] leading-relaxed">
            Una plataforma integral para controlar accesos, asistentes, métricas y finanzas.
          </p>
        </div>

      </div>

      {/* Panel Derecho (Formulario) */}
      <div className="flex-1 flex flex-col items-center p-6 sm:p-12 lg:p-16 relative bg-[#151719]">
        
        <div className="w-full max-w-[440px] flex flex-col my-auto page-transition-enter px-2 sm:px-0">
          
          {/* Logo en Mobile */}
          <div className="lg:hidden flex justify-center mb-8">
            <img 
              src="/logo-identifikte.png" 
              alt="IdentifiKTe Logo" 
              className="w-[260px] sm:w-[320px] h-auto object-contain"
              style={{ filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.8))' }}
            />
          </div>

          <div className="mb-10 text-center lg:text-left">
            <h1 className="text-3xl font-bold text-[#F4F6F5] tracking-tight mb-2">
              Iniciar sesión
            </h1>
            <p className="text-[15px] font-medium text-[#929A9D]">
              Ingresá a tu espacio de trabajo
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-[13px] font-semibold text-[#C5CCCE]">
                Correo electrónico
              </label>
              <input
                id="email"
                type="email"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-12 bg-[#25292B] border border-[#303538] hover:border-[#3A4043] rounded-[10px] px-4 text-[15px] text-[#F4F6F5] placeholder:text-[#7F898D] focus:outline-none focus:border-[#00E887] focus:ring-1 focus:ring-[#00E887]/50 transition-all shadow-sm"
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-[13px] font-semibold text-[#C5CCCE]">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-12 bg-[#25292B] border border-[#303538] hover:border-[#3A4043] rounded-[10px] px-4 pr-12 text-[15px] text-[#F4F6F5] placeholder:text-[#7F898D] focus:outline-none focus:border-[#00E887] focus:ring-1 focus:ring-[#00E887]/50 transition-all shadow-sm"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-4 text-[#7F898D] hover:text-[#F4F6F5] transition-colors focus:outline-none focus-visible:text-[#00E887]"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 text-[14px] text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-[8px] mt-2 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 mt-4 bg-[#00E887] text-[#151719] font-bold text-[15px] rounded-[10px] hover:bg-[#1ee690] hover:shadow-[0_0_15px_rgba(0,232,135,0.2)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 disabled:hover:shadow-none"
            >
              {loading ? <Loader2 size={18} className="animate-spin text-[#151719]" /> : null}
              Iniciar sesión
            </button>
          </form>

          <div className="mt-8 flex justify-center">
            <Link 
              to="/forgot-password" 
              className="text-[14px] font-medium text-[#929A9D] hover:text-[#00E887] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00E887] rounded px-2 py-1"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          
          <div className="mt-10 lg:hidden text-center">
            <p className="text-[12px] text-[#687176] font-medium">
              Gestioná tus eventos y operaciones desde un solo lugar.
            </p>
          </div>

        </div>

        {/* Footer global anclado al bottom del lado derecho */}
        <div className="absolute bottom-6 sm:bottom-10 w-full px-6 text-center lg:text-right lg:right-12 lg:px-0">
          <p className="text-[12px] font-medium text-[#687176]">
            © {new Date().getFullYear()} IdentifiKTe. Todos los derechos reservados.
          </p>
        </div>
      </div>
    </div>
  );
}
