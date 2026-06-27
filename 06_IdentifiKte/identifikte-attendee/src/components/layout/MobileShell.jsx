import { NavLink } from 'react-router-dom';
import { Home, Calendar, Wallet, CreditCard, User } from 'lucide-react';

export function MobileShell({ children }) {
  return (
    <div className="mobile-shell">
      <main className="content" style={{ padding: '24px' }}>
        {children}
      </main>
      
      <nav className="bottom-nav">
        <NavLink to="/" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Home size={20} />
          <span>Inicio</span>
        </NavLink>
        <NavLink to="/events" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Calendar size={20} />
          <span>Eventos</span>
        </NavLink>
        <NavLink to="/wallet" className="nav-item-wallet">
          <Wallet size={24} />
        </NavLink>
        <NavLink to="/payments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <CreditCard size={20} />
          <span>Pagos</span>
        </NavLink>
        <NavLink to="/profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <User size={20} />
          <span>Perfil</span>
        </NavLink>
      </nav>
    </div>
  );
}
