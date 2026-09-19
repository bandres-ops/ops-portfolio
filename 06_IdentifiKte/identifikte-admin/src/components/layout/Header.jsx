import { Bell, UserCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { BrandLogo } from '../ui/BrandLogo';

export const Header = ({ title, className = '' }) => (
  <header className={`sticky top-0 z-sticky flex h-16 w-full items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur md:px-8 ${className}`}>
    <div className="flex items-center gap-4">
      {/* Mobile Title (Sidebar handles desktop branding) */}
      <h2 className="text-lg font-semibold text-text-primary tracking-tight truncate md:hidden">
        {title || <BrandLogo />}
      </h2>
      <h2 className="hidden md:block text-lg font-semibold text-text-primary tracking-tight truncate">
        {title}
      </h2>
    </div>
    
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="compact" className="h-11 w-11 rounded-lg p-0" aria-label="Notificaciones">
        <Bell className="w-5 h-5 text-text-secondary" />
      </Button>
      <Button variant="ghost" size="compact" className="h-11 w-11 rounded-lg p-0" aria-label="Perfil de usuario">
        <UserCircle className="w-6 h-6 text-text-secondary" />
      </Button>
    </div>
  </header>
);
