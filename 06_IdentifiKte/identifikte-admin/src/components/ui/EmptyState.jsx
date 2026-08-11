import React from 'react';

export const EmptyState = ({ icon: Icon, title, message, action }) => (
  <div className="flex flex-col items-center justify-center p-12 text-center bg-surface-overlay rounded-xl border border-border-default w-full transition-colors duration-150">
    {Icon && (
      <div className="relative mb-6">
        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-surface-input text-text-tertiary">
          <Icon size={32} strokeWidth={1.5} />
        </div>
      </div>
    )}
    
    <h3 className="text-xl font-semibold text-text-primary mb-2">
      {title}
    </h3>
    
    <p className="text-[15px] text-text-secondary mb-8 max-w-[28rem] leading-relaxed">
      {message}
    </p>
    
    {action && (
      <div>
        {action}
      </div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
