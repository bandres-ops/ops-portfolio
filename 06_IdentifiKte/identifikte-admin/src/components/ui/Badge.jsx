import { forwardRef } from 'react';

export const Badge = forwardRef(
  ({ className = '', variant = 'default', ...props }, ref) => {
    const baseClasses = 'inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase transition-all duration-base ease-standard focus:outline-none focus:ring-2 focus:ring-brand-primary focus:ring-offset-2 focus:ring-offset-surface-base';

    const variantClasses = {
      default: 'bg-surface-input text-text-secondary border border-border-strong',
      success: 'bg-semantic-success/10 text-semantic-success border border-semantic-success/20',
      warning: 'bg-semantic-warning/10 text-semantic-warning border border-semantic-warning/20',
      error: 'bg-semantic-error/10 text-semantic-error border border-semantic-error/20',
      info: 'bg-semantic-info/10 text-semantic-info border border-semantic-info/20',
    };

    return (
      <div ref={ref} className={`${baseClasses} ${variantClasses[variant] || variantClasses.default} ${className}`} {...props} />
    );
  }
);
Badge.displayName = 'Badge';
