import React from 'react';

export const EmptyState = ({ icon: Icon, title, message, action, compact = false }) => (
  <div className={`flex flex-col items-center justify-center text-center w-full ${compact ? 'py-8 px-4' : 'py-16 px-8'}`}>
    {Icon && (
      <div className={`flex items-center justify-center rounded-xl bg-surface-input text-text-tertiary mb-5 ${compact ? 'w-12 h-12' : 'w-16 h-16'}`}>
        <Icon size={compact ? 24 : 32} strokeWidth={1.5} />
      </div>
    )}

    <h3 className={`font-semibold text-text-primary ${compact ? 'text-base mb-1' : 'text-lg mb-2'}`}>
      {title}
    </h3>

    {message && (
      <p className={`text-text-secondary max-w-md leading-relaxed ${compact ? 'text-xs mb-4' : 'text-sm mb-6'}`}>
        {message}
      </p>
    )}

    {action && (
      <div>{action}</div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
