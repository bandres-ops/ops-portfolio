import { User, Settings, HelpCircle, CreditCard, LogOut, ChevronRight } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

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
      <header style={{ textAlign: 'center', marginBottom: '40px', marginTop: '24px' }}>
        <div style={{ width: '96px', height: '96px', background: 'var(--surface-glass-dark)', borderRadius: '50%', margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--primary)' }}>
          <User size={48} color="var(--primary)" />
        </div>
        <h1 style={{ fontSize: '24px' }}>{user?.fullName || 'Asistente'}</h1>
        <p style={{ color: 'var(--text-soft)' }}>{user?.email || ''}</p>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {menuItems.map((item, index) => (
          <Link key={index} to={item.to} className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <item.icon size={20} color="var(--text-soft)" />
              <span style={{ fontSize: '16px', fontWeight: 500 }}>{item.label}</span>
            </div>
            <ChevronRight size={20} color="var(--text-soft)" />
          </Link>
        ))}
      </div>

      <button onClick={handleLogout} style={{ width: '100%', marginTop: '32px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: '20px', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '16px', fontWeight: 600 }}>
        <LogOut size={20} /> Cerrar Sesión
      </button>
    </MobileShell>
  );
}
