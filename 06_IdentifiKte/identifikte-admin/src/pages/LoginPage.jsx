import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { Lock, Loader2 } from 'lucide-react';
import logo from '../assets/logo.svg';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState('admin'); // 'admin' | 'staff'

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      
      if (role === 'admin') {
        if (!['admin', 'superadmin', 'owner'].includes(user.role)) {
          throw new Error('No tienes permisos de administrador. Usa el acceso STAFF.');
        }
        window.location.href = '/dashboard';
      } else {
        if (user.role !== 'staff') {
          throw new Error('No eres parte del staff operativo. Usa el ACCESO administrador.');
        }
        // Redirect to staff app. Hardcoded to localhost:5174 for dev, can use env in prod.
        const staffUrl = import.meta.env.VITE_STAFF_APP_URL || 'http://localhost:5174';
        window.location.href = staffUrl;
      }
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message || 'Error al iniciar sesión';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505] relative overflow-hidden" data-theme="dark">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-hansa-green/5 rounded-full blur-[100px] pointer-events-none" />
      
      <div className="w-full max-w-[400px] relative z-10 p-8 border border-white/5 rounded-3xl bg-[#0a0a0a]/80 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-col items-center mb-8">
          <div className="w-20 h-20 rounded-full border border-hansa-green/30 bg-[#000000] flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(34,197,94,0.15)] relative overflow-hidden">
             <div className="absolute inset-0 bg-hansa-green/10" />
             <img src={logo} alt="Logo" className="w-12 h-12 relative z-10 drop-shadow-md" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-white uppercase flex items-center">
            IDENTIFI<span className="text-cyan-500">KTE</span>
          </h1>
          <p className="text-[10px] text-zinc-500 tracking-[0.2em] font-medium uppercase mt-2">
            Acceso a perímetro restringido
          </p>
        </div>

        <div className="flex bg-[#000000] rounded-full p-1 border border-white/5 mb-8">
          <button
            type="button"
            onClick={() => setRole('admin')}
            className={`flex-1 py-2.5 text-xs font-bold tracking-widest uppercase rounded-full transition-all ${role === 'admin' ? 'bg-[#1a1a1a] text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-400'}`}
          >
            Acceso
          </button>
          <button
            type="button"
            onClick={() => setRole('staff')}
            className={`flex-1 py-2.5 text-xs font-bold tracking-widest uppercase rounded-full transition-all ${role === 'staff' ? 'bg-[#1a1a1a] text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-400'}`}
          >
            Staff
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-hansa-green flex items-center gap-1.5 uppercase tracking-wider">
              <Lock size={10} />
              ID de Operador (Email)
            </label>
            <input
              type="email"
              placeholder={role === 'admin' ? "admin@tuevento.com" : "operador@hansa.ops"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#050505] border border-white/5 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-700 focus:outline-none focus:border-hansa-green/50 focus:ring-1 focus:ring-hansa-green/50 transition-all font-mono"
              required
            />
          </div>

          <div className="space-y-1.5 pt-2">
            <label className="text-[10px] font-bold text-hansa-green flex items-center gap-1.5 uppercase tracking-wider">
              <Lock size={10} />
              Código de Acceso
            </label>
            <input
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#050505] border border-white/5 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-700 focus:outline-none focus:border-hansa-green/50 focus:ring-1 focus:ring-hansa-green/50 transition-all font-mono tracking-widest"
              required
            />
          </div>

          {error && (
            <div className="p-3 text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg text-center mt-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-8 bg-hansa-green text-black font-extrabold tracking-tight uppercase text-sm py-3.5 rounded-xl hover:bg-[#1db454] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(34,197,94,0.2)]"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : null}
            Iniciar secuencia de acceso <span className="font-sans">→</span>
          </button>
        </form>

        <div className="mt-8 flex flex-col items-center gap-4">
          <Link to="/forgot-password" className="text-[10px] font-bold text-zinc-600 hover:text-zinc-400 uppercase tracking-wider transition-colors">
            ¿Olvidaste tu contraseña?
          </Link>
          <span className="text-[8px] text-zinc-800 uppercase tracking-widest font-mono">
            IdentifiKte Intelligence System • V5.0
          </span>
        </div>
      </div>
    </div>
  );
}
