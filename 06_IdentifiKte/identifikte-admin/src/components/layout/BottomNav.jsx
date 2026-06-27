import { NavLink } from 'react-router-dom';
import { Home, QrCode, Users } from 'lucide-react';

const MOBILE_NAVIGATION = [
  { name: 'Inicio', href: '/dashboard', icon: Home },
  { name: 'Scan', href: '/scan', icon: QrCode },
  { name: 'Directorio', href: '/attendees', icon: Users },
];

export const BottomNav = ({ className = '' }) => (
  <nav className={`md:hidden fixed bottom-0 left-0 w-full z-sticky glass-surface border-t border-border-default flex items-center justify-around h-16 pb-safe transition-colors duration-fast ${className}`}>
    {MOBILE_NAVIGATION.map((item) => (
      <NavLink
        key={item.name}
        to={item.href}
        className={({ isActive }) =>
          `flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors duration-fast outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-inset ${
            isActive 
              ? 'text-brand-primary' 
              : 'text-text-tertiary hover:text-text-primary active:scale-[0.98]'
          }`
        }
      >
        <item.icon className={`w-5 h-5 ${item.name === 'Scan' ? 'w-6 h-6' : ''}`} aria-hidden="true" />
        <span className="text-[10px] font-medium leading-none">{item.name}</span>
      </NavLink>
    ))}
  </nav>
);
