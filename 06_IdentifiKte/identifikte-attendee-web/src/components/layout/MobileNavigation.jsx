import React from 'react';
import { cn } from '../../utils/cn';

// Mobile Navigation - Strictly anchored to bottom (Thumb-Zone)
// Max 3 tabs for minimum friction.
export const MobileNavigation = ({ tabs, activeTab, onTabChange, className }) => {
  return (
    <nav className={cn(
      "fixed bottom-0 left-0 right-0 z-layout border-t border-border-subtle bg-surface-base/90 backdrop-blur-md pb-safe",
      className
    )}>
      <div className="flex items-center justify-around h-[64px] px-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className="relative flex flex-col items-center justify-center w-full h-full gap-1 outline-none touch-manipulation"
              aria-current={isActive ? "page" : undefined}
            >
              {/* Micro-interaction highlight */}
              {isActive && (
                <div className="absolute top-0 w-8 h-1 bg-brand-primary rounded-b-4 animate-in zoom-in-50 duration-fast ease-standard" />
              )}
              
              <tab.icon 
                className={cn(
                  "w-6 h-6 transition-colors duration-fast ease-standard",
                  isActive ? "text-brand-primary" : "text-text-secondary"
                )} 
              />
              <span className={cn(
                "text-[10px] font-medium transition-colors duration-fast",
                isActive ? "text-brand-primary" : "text-text-secondary"
              )}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
