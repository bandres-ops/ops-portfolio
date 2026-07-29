import { Link, useNavigate } from 'react-router-dom';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { HelpBlock } from '../components/ui/HelpBlock';

export default function Registro() {
  const navigate = useNavigate();

  const handleRegister = (e) => {
    e.preventDefault();
    navigate('/');
  };

  return (
    <div className="min-h-screen p-6 flex flex-col justify-center bg-surface-base">
      <div className="w-full max-w-sm mx-auto">
        <h1 className="text-3xl font-bold text-text-primary mb-2">Crear Cuenta</h1>
        <p className="text-text-secondary mb-8">Únete para gestionar tus eventos.</p>

        <form onSubmit={handleRegister} className="flex flex-col gap-4">
          <Input 
            label="Nombre Completo"
            type="text" 
            placeholder="Juan Pérez" 
            required
          />
          <Input 
            label="Email"
            type="email" 
            placeholder="tu@email.com" 
            required
          />
          <Input 
            label="Contraseña"
            type="password" 
            placeholder="••••••••" 
            required
          />
          
          <Button type="submit" className="w-full mt-4 h-12 text-base rounded-xl">
            Registrarme
          </Button>
        </form>

        <p className="text-center mt-8 text-text-secondary font-medium">
          ¿Ya tienes cuenta? <Link to="/login" className="text-brand-primary hover:text-brand-secondary transition-colors ml-1">Ingresa</Link>
        </p>

        <HelpBlock />
      </div>
    </div>
  );
}
