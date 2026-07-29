import { ArrowLeft, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export default function Help() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-surface-base p-6">
      <header className="flex items-center gap-4 mb-8">
        <button 
          onClick={() => navigate(-1)} 
          className="p-3 bg-surface-overlay hover:bg-surface-sunken text-text-primary rounded-full transition-colors"
        >
          <ArrowLeft size={24} />
        </button>
        <h1 className="text-2xl font-bold text-text-primary">Ayuda</h1>
      </header>

      <div className="text-center mt-12 flex flex-col items-center max-w-sm mx-auto">
        <MessageCircle size={64} className="text-border-strong mb-6 opacity-50" />
        <h3 className="text-xl font-bold text-text-primary mb-3">¿Necesitas asistencia?</h3>
        <p className="text-text-secondary mb-8">Nuestro equipo de soporte está disponible 24/7 para ayudarte con tus entradas o pagos.</p>
        <Button className="w-full text-base h-12 rounded-xl">
          Contactar Soporte
        </Button>
      </div>
    </div>
  );
}
