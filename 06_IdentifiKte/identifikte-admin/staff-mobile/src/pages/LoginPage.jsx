import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
  useEffect(() => {
    // Redirigir al portal unificado de login (SSO) en el admin panel
    const adminUrl = import.meta.env.VITE_ADMIN_APP_URL || 'http://localhost:5173';
    window.location.href = `${adminUrl}/login`;
  }, []);

  return (
    <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center gap-4 text-white">
      <Loader2 size={32} className="animate-spin text-hansa-green" />
      <p className="text-sm text-zinc-500 uppercase tracking-widest font-mono">Redirigiendo al portal seguro...</p>
    </div>
  );
}
