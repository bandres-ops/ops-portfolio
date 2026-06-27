import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../components/ui/Card';

export default function Settings() {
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
        <h1 className="text-2xl font-bold text-text-primary">Configuración</h1>
      </header>

      <div className="flex flex-col gap-3">
        <Card className="flex justify-between items-center p-5">
          <div>
            <h4 className="text-base font-semibold text-text-primary">Notificaciones Push</h4>
            <p className="text-text-secondary text-sm mt-1">Avisos de tus eventos</p>
          </div>
          <input 
            type="checkbox" 
            defaultChecked 
            className="w-6 h-6 rounded text-brand-primary focus:ring-brand-primary"
          />
        </Card>
        
        <Card className="flex justify-between items-center p-5">
          <div>
            <h4 className="text-base font-semibold text-text-primary">Modo Oscuro</h4>
            <p className="text-text-secondary text-sm mt-1">Obligar modo noche</p>
          </div>
          <input 
            type="checkbox" 
            defaultChecked 
            className="w-6 h-6 rounded text-brand-primary focus:ring-brand-primary"
          />
        </Card>
      </div>
    </div>
  );
}
