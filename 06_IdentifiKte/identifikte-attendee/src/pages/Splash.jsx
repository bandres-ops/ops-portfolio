import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import { SEO } from '../components/ui/SEO';

export default function Splash() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/login');
    }, 2000);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface-base">
      <SEO 
        title="Bienvenido" 
        description="Accede a tus entradas de IdentifiKte" 
        url={window.location.href} 
      />
      <h1 className="text-5xl font-black text-brand-primary mb-8 tracking-tighter">IdentifiKte</h1>
      <Loader2 size={32} className="animate-spin text-text-secondary" />
    </div>
  );
}
