import React from 'react';

export const EmptyState = ({ icon: Icon, title, message, action }) => (
  <div className="flex flex-col items-center justify-center p-12 text-center bg-surface-elevated rounded-12 border border-border-default shadow-sm w-full">
    {Icon && (
      <div className="flex items-center justify-center w-16 h-16 rounded-full bg-surface-overlay mb-6 text-text-tertiary">
        <Icon size={32} />
      </div>
    )}
    <h3 className="text-xl font-semibold text-text-primary mb-2">{title}</h3>
    <p className="text-base text-text-secondary mb-6 max-w-md leading-relaxed">{message}</p>
    {action && (
      <div className="mt-2">
        {action}
      </div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
