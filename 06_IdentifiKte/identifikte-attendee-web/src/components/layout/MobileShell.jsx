import { NavLink } from 'react-router-dom';
import { Home, Wallet, User, IdCard, Compass } from 'lucide-react';
import { cn } from '../../utils/cn';

export function MobileShell({ children }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background pb-[calc(env(safe-area-inset-bottom)+96px)] pt-[env(safe-area-inset-top)] text-text-primary">
      <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
        {children}
      </main>
      
      <nav aria-label="Navegación principal" className="fixed bottom-[calc(env(safe-area-inset-bottom)+12px)] left-3 right-3 flex h-16 items-center justify-around rounded-2xl border border-border bg-surface-base/95 shadow-lg backdrop-blur-xl z-layout sm:left-4 sm:right-4">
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
          to="/explore"
          className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-[11px] transition-colors w-16", isActive ? "text-brand-primary font-medium" : "text-text-secondary hover:text-text-primary")}
          aria-label="Explorar eventos"
        >
          {({ isActive }) => <><Compass size={22} className={isActive ? "text-brand-primary" : ""} /><span>Explorar</span></>}
        </NavLink>

        <NavLink
          to="/cards"
          className={({ isActive }) => cn("flex flex-col items-center justify-center gap-1 text-[11px] transition-colors w-16", isActive ? "text-brand-primary font-medium" : "text-text-secondary hover:text-text-primary")}
          aria-label="Mi carnet"
        >
          {({ isActive }) => <><IdCard size={22} className={isActive ? "text-brand-primary" : ""} /><span>Carnet</span></>}
        </NavLink>
        
        <NavLink 
          to="/wallet"
          aria-label="Mis Entradas"
        >
          {({ isActive }) => (
            <div className={`relative -top-2 flex h-12 w-12 items-center justify-center rounded-xl border transition-[background-color,border-color,box-shadow,transform] active:scale-[0.98] ${
              isActive
                ? 'border-brand-primary bg-brand-primary text-text-inverse shadow-md shadow-brand-primary/20'
                : 'border-border bg-surface-elevated text-text-secondary'
            }`}>
              <Wallet size={24} />
            </div>
          )}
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
