import { forwardRef } from 'react';

export const Badge = forwardRef(
  ({ className = '', variant = 'default', ...props }, ref) => {
    const baseClasses = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-brand-primary focus:ring-offset-2 focus:ring-offset-surface-base';

    const variantClasses = {
      default: 'bg-surface text-text-primary border border-border',
      success: 'bg-semantic-success/20 text-success border border-semantic-success/30',
      warning: 'bg-semantic-warning/20 text-warning border border-semantic-warning/30',
      error: 'bg-semantic-error/20 text-danger border border-semantic-error/30',
      info: 'bg-semantic-info/20 text-info border border-semantic-info/30',
    };

    return (
      <div ref={ref} className={`${baseClasses} ${variantClasses[variant] || variantClasses.default} ${className}`} {...props} />
    );
  }
);
Badge.displayName = 'Badge';
