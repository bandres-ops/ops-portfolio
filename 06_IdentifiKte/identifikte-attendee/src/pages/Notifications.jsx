import { BellOff, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export default function Notifications() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-surface-base p-6 flex flex-col">
      <header className="flex items-center gap-4 mb-8">
        <button 
          onClick={() => navigate(-1)} 
          className="p-3 bg-surface-overlay hover:bg-surface-sunken text-text-primary rounded-full transition-colors"
        >
          <ArrowLeft size={24} />
        </button>
        <h1 className="text-2xl font-bold text-text-primary">Notificaciones</h1>
      </header>

      <div className="flex-1 flex items-center justify-center -mt-16">
        <EmptyState 
          icon={BellOff}
          title="Sin notificaciones"
          message="Aquí aparecerán alertas importantes sobre tus eventos, como cambios de horario o anuncios de los organizadores."
        />
      </div>
    </div>
  );
}
