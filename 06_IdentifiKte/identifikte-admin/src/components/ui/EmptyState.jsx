import React from 'react';

export const EmptyState = ({ icon: Icon, title, message, action }) => (
  <div className="relative overflow-hidden flex flex-col items-center justify-center p-14 text-center bg-surface-base rounded-[24px] border border-border-default shadow-sm w-full group transition-all duration-500 hover:shadow-md hover:border-border-strong">
    {/* Abstract Background Decoration */}
    <div className="absolute inset-0 bg-gradient-to-br from-surface-overlay/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
    
    {Icon && (
      <div className="relative mb-8">
        <div className="absolute inset-0 bg-brand-primary opacity-5 rounded-full scale-150 blur-xl group-hover:scale-[2] transition-transform duration-700" />
        <div className="relative flex items-center justify-center w-20 h-20 rounded-2xl bg-surface-elevated border border-border-default shadow-sm text-text-secondary group-hover:-translate-y-1 group-hover:text-brand-primary transition-all duration-500">
          <Icon size={36} strokeWidth={1.5} />
        </div>
      </div>
    )}
    
    <h3 className="relative text-2xl font-bold tracking-tight text-text-primary mb-3">
      {title}
    </h3>
    
    <p className="relative text-[15px] text-text-secondary mb-8 max-w-[28rem] leading-relaxed">
      {message}
    </p>
    
    {action && (
      <div className="relative z-10 transition-transform duration-300 group-hover:scale-[1.02]">
        {action}
      </div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
