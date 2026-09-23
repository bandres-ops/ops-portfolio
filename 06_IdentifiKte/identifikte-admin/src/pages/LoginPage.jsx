import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { Eye, EyeOff } from 'lucide-react';
import { Loader } from '../components/ui/Loader';
import { SEO } from '../components/ui/SEO';
import { BrandLogo } from '../components/ui/BrandLogo';
import LegalModal from '../components/legal/LegalModal';

export default function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [legalModal, setLegalModal] = useState({ isOpen: false, tab: 'terms' });
  
  // MFA states
  const [mfaChallengeToken, setMfaChallengeToken] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mfaChallengeToken) {
        // MFA verification
        const user = await verifyMfa(mfaChallengeToken, mfaCode, isRecoveryMode);
        if (user.role === 'staff') {
          toast.info('Ingresaste como Staff. Redirigiendo al escáner...');
        } else {
          toast.success('Sesión iniciada correctamente.');
        }
        return;
      }

      // Initial login
      const result = await login(email, password);
      
      if (result.mfaRequired) {
        setMfaChallengeToken(result.challengeToken);
        toast.info('Ingresa tu código de autenticación.');
        return;
      }

      const user = result;
      if (user.role === 'staff') {
        toast.info('Ingresaste como Staff. Redirigiendo al escáner...');
      } else {
        toast.success('Sesión iniciada correctamente.');
      }
    } catch (err) {
      const errorCode = err.response?.data?.error?.code;
      const msg = err.response?.data?.error?.message || (err.request
        ? 'No pudimos conectarnos al servidor. Verificá tu conexión e intentá nuevamente.'
        : 'Correo o contraseña incorrectos. Por favor, verificá tus datos.');
      
      if (errorCode === 'EMAIL_NOT_VERIFIED') {
        setError({ message: msg, canResend: true });
      } else {
        setError({ message: msg, canResend: false });
      }
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      setLoading(true);
      const api = (await import('../services/api')).default;
      await api.post('/api/auth/email/resend', { email });
      toast.success('Se ha reenviado el enlace de verificación.');
      setError({ message: 'Revisa tu bandeja de entrada para verificar tu correo.', canResend: false });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error al reenviar el correo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-background font-sans selection:bg-[#00E887]/30 text-text-primary">
      <SEO 
        title="Iniciar Sesión | IDENTIFIKTE" 
        description="Ingresá a tu espacio de trabajo de IDENTIFIKTE" 
        url={window.location.href} 
      />

      {/* Panel Izquierdo (Branding - Oculto en Mobile) */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-header-background border-r border-border relative overflow-hidden px-16 xl:px-24 py-12 z-0">
        
        {/* Fondo abstracto (Patrón de nodos/conexiones sutil) */}
        {/* Fondo Decorativo Sutil (Datos/Eventos) */}
        <div className="absolute inset-0 z-[-1] pointer-events-none overflow-hidden bg-header-background">
          {/* Trama abstracta de red/nodos */}
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0 opacity-[0.04]">
            <defs>
              <pattern id="data-mesh" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
                <circle cx="30" cy="30" r="1.5" fill="#00E887" />
                <circle cx="90" cy="20" r="1" fill="#007BFF" />
                <circle cx="10" cy="90" r="1.5" fill="#007BFF" />
                <circle cx="80" cy="100" r="2" fill="#00E887" />
                <circle cx="50" cy="60" r="1" fill="#00E887" />
                <path d="M30,30 L90,20 L50,60 Z" fill="none" stroke="#00E887" strokeWidth="0.5" />
                <path d="M30,30 L10,90 L50,60 Z" fill="none" stroke="#007BFF" strokeWidth="0.3" />
                <path d="M90,20 L80,100 L50,60 Z" fill="none" stroke="#00E887" strokeWidth="0.4" />
                <path d="M10,90 L80,100 Z" fill="none" stroke="#007BFF" strokeWidth="0.3" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#data-mesh)" />
          </svg>
          
          {/* Máscaras para desvanecer la trama sutilmente */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#102A25] via-[#102A25]/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#102A25] via-[#102A25]/50 to-transparent" />
          
          {/* Profundidad visual: Luces desenfocadas */}
          <div className="absolute -top-[10%] -left-[10%] w-[60%] h-[60%] rounded-full bg-[#063C2D] blur-[120px] opacity-40" />
          <div className="absolute top-[60%] -right-[10%] w-[60%] h-[60%] rounded-full bg-[#00E887] blur-[150px] opacity-[0.06]" />
        </div>

        {/* Contenido principal del panel (Logo + Mensaje) */}
        <div className="relative z-10 flex flex-col justify-start pt-[15%] 2xl:pt-[20%] h-full">
          <img 
            src="/identifikte-logo-blanco.svg" 
            alt="IdentifiKTe Logo" 
            className="w-[220px] md:w-[280px] h-auto object-contain origin-left relative z-0 pointer-events-none mb-6"
            style={{ filter: 'drop-shadow(0 6px 14px rgba(0, 0, 0, 0.24))' }}
          />
          <h2 className="relative z-10 text-[30px] xl:text-[34px] font-[700] tracking-tight text-text-primary leading-snug mb-4 max-w-[430px]">
            Gestioná tus eventos y operaciones desde un solo lugar.
          </h2>
          <p className="text-[15px] xl:text-[16px] text-text-secondary max-w-[430px] leading-relaxed">
            Una plataforma integral para controlar accesos, asistentes, métricas y finanzas.
          </p>
        </div>

      </div>

      {/* Panel Derecho (Formulario) */}
      <div className="flex-1 flex flex-col items-center p-6 pb-28 sm:p-12 sm:pb-28 lg:p-16 lg:pb-28 relative bg-background overflow-y-auto overflow-x-hidden">
        
        <div className="w-full max-w-[440px] flex flex-col my-auto page-transition-enter px-2 sm:px-0">
          
          {/* Logo en Mobile */}
          <div className="lg:hidden flex justify-center mb-8">
            <img 
              src="/identifikte-logo-blanco.svg" 
              alt="IdentifiKTe Logo" 
              className="w-[200px] sm:w-[240px] h-auto object-contain relative z-0 pointer-events-none"
              style={{ filter: 'drop-shadow(0 6px 14px rgba(0, 0, 0, 0.24))' }}
            />
          </div>

          <div className="mb-10 text-center lg:text-left">
            <h1 className="text-3xl font-bold text-text-primary tracking-tight mb-2">
              Iniciar sesión
            </h1>
            <p className="text-[15px] font-medium text-text-secondary">
              Ingresá a tu espacio de trabajo
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {!mfaChallengeToken ? (
              <>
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
                    className="w-full h-12 bg-input-background border border-border hover:border-[#3A4043] rounded-[10px] px-4 text-[15px] text-text-primary placeholder:text-[#7F898D] focus:outline-none focus:border-[#00E887] focus:ring-1 focus:ring-[#00E887]/50 transition-all shadow-sm"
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
                      className="w-full h-12 bg-input-background border border-border hover:border-[#3A4043] rounded-[10px] px-4 pr-12 text-[15px] text-text-primary placeholder:text-[#7F898D] focus:outline-none focus:border-[#00E887] focus:ring-1 focus:ring-[#00E887]/50 transition-all shadow-sm"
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
              </>
            ) : (
              <div className="space-y-4">
                <div className="p-4 bg-surface/50 border border-border rounded-xl">
                  <p className="text-sm text-text-secondary mb-4 text-center">
                    {isRecoveryMode 
                      ? "Ingresa un código de recuperación válido."
                      : "Abre tu aplicación de autenticación e ingresa el código de 6 dígitos."}
                  </p>
                  <div className="space-y-2">
                    <label htmlFor="mfaCode" className="block text-[13px] font-semibold text-[#C5CCCE] text-center">
                      {isRecoveryMode ? "Código de Recuperación" : "Código de Autenticación"}
                    </label>
                    <input
                      id="mfaCode"
                      type="text"
                      placeholder={isRecoveryMode ? "Ej. a1b2c3d4" : "000000"}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      className="w-full h-12 bg-input-background border border-border hover:border-[#3A4043] rounded-[10px] px-4 text-center text-xl tracking-[0.2em] font-mono text-text-primary focus:outline-none focus:border-[#00E887] focus:ring-1 focus:ring-[#00E887]/50 transition-all shadow-sm"
                      required
                      autoComplete="off"
                    />
                  </div>
                </div>
                
                <div className="flex justify-center mt-2">
                  <button
                    type="button"
                    onClick={() => setIsRecoveryMode(!isRecoveryMode)}
                    className="text-[13px] font-medium text-text-secondary hover:text-[#00E887] transition-colors"
                  >
                    {isRecoveryMode ? "Usar código de autenticación normal" : "¿No tienes acceso a tu app? Usar código de recuperación"}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 text-[14px] text-danger bg-semantic-error/10 border border-semantic-error/20 rounded-[8px] mt-2 font-medium flex flex-col gap-2">
                <span>{typeof error === 'string' ? error : error.message}</span>
                {typeof error === 'object' && error.canResend && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={loading}
                    className="text-[13px] font-bold text-[#00E887] hover:text-[#1ee690] self-start"
                  >
                    Reenviar correo de verificación
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 mt-4 bg-[#00E887] text-[#151719] font-bold text-[15px] rounded-[10px] hover:bg-[#1ee690] hover:shadow-[0_0_15px_rgba(0,232,135,0.2)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 disabled:hover:shadow-none"
            >
              {loading ? <Loader size={18} decorative className="text-[#151719]" /> : null}
              {mfaChallengeToken ? 'Verificar' : 'Iniciar sesión'}
            </button>
          </form>

          <div className="mt-8 flex justify-center">
            <Link 
              to="/forgot-password" 
              className="text-[14px] font-medium text-text-secondary hover:text-[#00E887] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00E887] rounded px-2 py-1"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          
          <div className="mt-10 lg:hidden text-center">
            <p className="text-[12px] text-text-muted font-medium">
              Gestioná tus eventos y operaciones desde un solo lugar.
            </p>
          </div>

        </div>

        {/* Footer global anclado al bottom del lado derecho */}
        <div className="absolute bottom-6 w-full px-6 text-center lg:text-right lg:right-12 lg:px-0 space-y-2">
          <div className="flex items-center justify-center lg:justify-end gap-4 text-[12px] font-medium text-text-secondary">
            <button onClick={() => setLegalModal({ isOpen: true, tab: 'terms' })} className="hover:text-[#00E887] transition-colors">Términos y Condiciones</button>
            <span>•</span>
            <button onClick={() => setLegalModal({ isOpen: true, tab: 'privacy' })} className="hover:text-[#00E887] transition-colors">Política de Privacidad</button>
          </div>
          <p className="text-[12px] font-medium text-text-muted">
            © {new Date().getFullYear()} IdentifiKte. Todos los derechos reservados.
          </p>
        </div>
      </div>

      <LegalModal 
        isOpen={legalModal.isOpen} 
        onClose={() => setLegalModal({ ...legalModal, isOpen: false })} 
        defaultTab={legalModal.tab}
      />
    </div>
  );
}
