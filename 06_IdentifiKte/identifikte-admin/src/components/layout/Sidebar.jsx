import { NavLink } from 'react-router-dom';
import { Calendar, Users, BarChart3, Settings } from 'lucide-react';

const ADMIN_NAVIGATION = [
  { name: 'Eventos', href: '/events', icon: Calendar },
  { name: 'Asistentes', href: '/attendees', icon: Users },
  { name: 'Métricas', href: '/metrics', icon: BarChart3 },
];

const ADMIN_SECONDARY_NAVIGATION = [
  { name: 'Configuración', href: '/settings', icon: Settings },
];

export const Sidebar = ({ className = '' }) => (
  <aside className={`hidden md:flex flex-col w-64 h-screen bg-surface-base border-r border-border-default sticky top-0 transition-colors duration-fast ${className}`}>
    <div className="p-6">
      <h1 className="text-xl font-bold text-text-primary tracking-tight">IdentifiKte</h1>
    </div>
    
    <nav className="flex-1 px-4 space-y-1 overflow-y-auto outline-none">
      {ADMIN_NAVIGATION.map((item) => (
        <NavLink
          key={item.name}
          to={item.href}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-fast ease-standard outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base ${
              isActive 
                ? 'bg-surface-elevated text-brand-primary shadow-sm' 
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay'
            }`
          }
        >
          <item.icon className="w-5 h-5" aria-hidden="true" />
          {item.name}
        </NavLink>
      ))}
    </nav>

    {/* Secondary Navigation (Bottom) */}
    <div className="p-4 border-t border-border-subtle">
      <nav className="space-y-1">
        {ADMIN_SECONDARY_NAVIGATION.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all duration-fast ease-standard outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base ${
                isActive 
                  ? 'bg-surface-elevated text-brand-primary shadow-sm' 
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay'
              }`
            }
          >
            <item.icon className="w-5 h-5" aria-hidden="true" />
            {item.name}
          </NavLink>
        ))}
      </nav>
    </div>
  </aside>
);
