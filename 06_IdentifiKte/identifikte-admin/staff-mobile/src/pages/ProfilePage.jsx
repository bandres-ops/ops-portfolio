import { User, LogOut, Settings } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';

export default function ProfilePage() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <MobileShell eventId={user?.eventId} eventName="Staff">
      <section style={{ textAlign: 'center', padding: '40px 0', borderBottom: '1px solid var(--border)', marginBottom: '24px' }}>
        <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: 'var(--surface)', border: '2px solid var(--primary)', margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <User size={48} color="var(--primary)" />
        </div>
        <h2 style={{ fontSize: '24px', marginBottom: '8px' }}>Staff Operativo</h2>
        <p style={{ color: 'var(--text-soft)' }}>{user?.email || 'staff@evento.com'}</p>
        <div style={{ display: 'inline-block', padding: '4px 12px', background: 'rgba(139,92,246,0.1)', color: 'var(--primary)', borderRadius: '16px', marginTop: '12px', fontWeight: 600 }}>ID Evento: {user?.eventId || '---'}</div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <Link to="/settings" className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '24px', textDecoration: 'none', color: 'inherit' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <Settings size={24} color="var(--text-soft)" />
            <span style={{ fontSize: '18px', fontWeight: 600 }}>Configuración</span>
          </div>
        </Link>
        
        <button onClick={handleLogout} className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '24px', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', marginTop: '24px' }}>
          <LogOut size={24} />
          <span style={{ fontSize: '18px', fontWeight: 600 }}>Cerrar Sesión</span>
        </button>
      </section>
    </MobileShell>
  );
}
