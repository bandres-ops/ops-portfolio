import { NavLink } from 'react-router-dom';
import { Home, Wallet, User } from 'lucide-react';

export function MobileShell({ children }) {
  return (
    <div className="mobile-shell">
      <main className="content" style={{ padding: '24px' }}>
        {children}
      </main>
      
      <nav className="bottom-nav">
        <NavLink to="/" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} aria-label="Inicio">
          <Home size={24} />
          <span style={{ marginTop: '4px', fontSize: '12px' }}>Inicio</span>
        </NavLink>
        
        <NavLink to="/wallet" className="nav-item-wallet" aria-label="Billetera QR">
          <Wallet size={28} />
        </NavLink>
        
        <NavLink to="/profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} aria-label="Perfil">
          <User size={24} />
          <span style={{ marginTop: '4px', fontSize: '12px' }}>Perfil</span>
        </NavLink>
      </nav>
    </div>
  );
}
