import React from 'react';
import { cn } from '../../utils/cn';

// Ultra-compact density for quick operational filtering
export const FilterBar = ({ children, onReset, activeCount = 0, className }) => {
  return (
    <div className={cn("col-span-full flex flex-wrap items-center gap-2 p-2 rounded-8 bg-surface-overlay border border-border-default", className)}>
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {children}
      </div>
      
      {(activeCount > 0 || onReset) && (
        <div className="flex items-center gap-3 pl-3 border-l border-border-subtle shrink-0">
          {activeCount > 0 && (
            <span className="text-12 text-text-tertiary">
              {activeCount} active
            </span>
          )}
          <button
            onClick={onReset}
            className="text-12 font-medium text-text-secondary hover:text-text-primary transition-colors focus:outline-none"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
};

// Combinable Filter Chip
export const FilterChip = ({ label, active, onClick, className }) => {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center px-2.5 py-1 rounded-4 text-12 font-medium border transition-colors duration-fast ease-standard focus:outline-none focus:ring-2 focus:ring-border-focus",
        active 
          ? "bg-brand-primary/10 border-brand-primary text-brand-primary" 
          : "bg-surface-base border-border-subtle text-text-secondary hover:border-border-default hover:text-text-primary"
      )}
    >
      {label}
    </button>
  );
};
