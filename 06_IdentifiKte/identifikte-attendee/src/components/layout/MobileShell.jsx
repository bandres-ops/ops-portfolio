import { NavLink } from 'react-router-dom';
import { Home, Wallet, User } from 'lucide-react';
import { cn } from '../../utils/cn';

export function MobileShell({ children }) {
  return (
    <div className="flex flex-col min-h-screen pb-[90px] bg-surface-base text-text-primary">
      <main className="flex-1 p-6">
        {children}
      </main>
      
      <nav className="fixed bottom-[calc(env(safe-area-inset-bottom)+16px)] left-4 right-4 h-16 bg-surface-base/85 backdrop-blur-xl border border-border-default rounded-full flex justify-around items-center z-layout shadow-lg">
        <NavLink 
          to="/" 
          className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-[11px] transition-colors w-16", isActive ? "text-brand-primary font-medium" : "text-text-secondary hover:text-text-primary")}
          aria-label="Inicio"
        >
          {({ isActive }) => (
            <>
              <Home size={24} className={isActive ? "text-brand-primary" : ""} />
              <span>Inicio</span>
            </>
          )}
        </NavLink>
        
        <NavLink 
          to="/wallet" 
          className="relative -top-3 w-14 h-14 rounded-full bg-gradient-to-br from-brand-primary to-brand-secondary flex items-center justify-center text-text-inverse shadow-[0_8px_16px_rgba(139,92,246,0.4)] transition-transform hover:scale-105 active:scale-95" 
          aria-label="Mis Entradas"
        >
          <Wallet size={28} />
        </NavLink>
        
        <NavLink 
          to="/profile" 
          className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-[11px] transition-colors w-16", isActive ? "text-brand-primary font-medium" : "text-text-secondary hover:text-text-primary")}
          aria-label="Perfil"
        >
          {({ isActive }) => (
            <>
              <User size={24} className={isActive ? "text-brand-primary" : ""} />
              <span>Perfil</span>
            </>
          )}
        </NavLink>
      </nav>
    </div>
  );
}
