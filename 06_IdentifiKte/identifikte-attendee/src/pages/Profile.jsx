import { User, Settings, HelpCircle, CreditCard, LogOut, ChevronRight } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const menuItems = [
    { icon: CreditCard, label: 'Transacciones y Pagos', to: '/payments' },
    { icon: Settings, label: 'Configuración', to: '/settings' },
    { icon: HelpCircle, label: 'Ayuda', to: '/help' },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/splash');
  };

  return (
    <MobileShell>
      <header className="text-center mb-10 mt-6 flex flex-col items-center">
        <div className="w-24 h-24 bg-surface-overlay rounded-full mb-4 flex items-center justify-center border-2 border-brand-primary shadow-lg overflow-hidden">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
          ) : (
            <User size={48} className="text-brand-primary" />
          )}
        </div>
        <h1 className="text-2xl font-bold text-text-primary">{user?.fullName || 'Asistente'}</h1>
        <p className="text-text-secondary mt-1 font-medium">{user?.email || ''}</p>
      </header>

      <div className="flex flex-col gap-3">
        {menuItems.map((item, index) => (
          <Link key={index} to={item.to} className="block group">
            <Card className="flex items-center justify-between p-5 hover:border-brand-primary hover:bg-brand-primary/5 transition-colors">
              <div className="flex items-center gap-4">
                <div className="p-2 bg-surface-overlay rounded-lg text-text-secondary group-hover:text-brand-primary group-hover:bg-brand-primary/10 transition-colors">
                  <item.icon size={22} />
                </div>
                <span className="text-base font-semibold text-text-primary">{item.label}</span>
              </div>
              <ChevronRight size={20} className="text-text-tertiary group-hover:text-brand-primary transition-colors" />
            </Card>
          </Link>
        ))}
      </div>

      <button 
        onClick={handleLogout} 
        className="w-full mt-10 bg-semantic-error/10 text-semantic-error p-5 rounded-2xl flex items-center justify-center gap-2 text-base font-bold hover:bg-semantic-error/20 transition-colors"
      >
        <LogOut size={20} /> Cerrar Sesión
      </button>
    </MobileShell>
  );
}
