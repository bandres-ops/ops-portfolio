import React from 'react';
import { cn } from '../../utils/cn';

export const Sidebar = ({ children, className }) => {
  return (
    <nav className={cn("flex flex-col h-full overflow-y-auto py-6 gap-2", className)} aria-label="Sidebar">
      {children}
    </nav>
  );
};

export const SidebarItem = ({ active, icon: Icon, label, statusDot, ...props }) => {
  return (
    <button
      className={cn(
        "flex w-full items-center gap-3 px-6 py-2 transition-colors duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-inset",
        active ? "bg-surface-overlay text-brand-primary font-medium" : "text-text-secondary hover:bg-surface-overlay/50 hover:text-text-primary"
      )}
      aria-current={active ? "page" : undefined}
      {...props}
    >
      {Icon && <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />}
      <span className="truncate flex-1 text-left text-14">{label}</span>
      {statusDot && (
        <span className={cn("w-2 h-2 rounded-full shrink-0", 
          statusDot === 'success' && "bg-state-success",
          statusDot === 'warning' && "bg-state-warning",
          statusDot === 'error' && "bg-state-error",
        )} />
      )}
    </button>
  );
};

export const SidebarGroup = ({ label, children }) => (
  <div className="flex flex-col mb-4">
    <h3 className="px-6 text-12 font-semibold text-text-tertiary mb-2 uppercase tracking-wide">
      {label}
    </h3>
    {children}
  </div>
);
