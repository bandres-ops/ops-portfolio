import React from 'react';

export const EmptyState = ({ icon: Icon, title, message, action }) => (
  <div className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center sm:px-8">
    {Icon && (
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-input-background text-text-muted">
        <Icon size={32} />
      </div>
    )}
    <h3 className="mb-2 text-lg font-semibold text-text-primary">{title}</h3>
    <p className="mb-6 max-w-md text-sm leading-relaxed text-text-secondary">{message}</p>
    {action && (
      <div className="mt-2">
        {action}
      </div>
    )}
  </div>
);
EmptyState.displayName = 'EmptyState';
