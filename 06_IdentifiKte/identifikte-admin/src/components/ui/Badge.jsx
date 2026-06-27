import { forwardRef } from 'react';

export const Badge = forwardRef(
  ({ className = '', variant = 'default', ...props }, ref) => {
    const baseClasses = 'inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase transition-all duration-base ease-standard focus:outline-none focus:ring-2 focus:ring-brand-primary focus:ring-offset-2 focus:ring-offset-surface-base';

    const variantClasses = {
      default: 'bg-surface-elevated text-text-secondary border border-border-default shadow-sm',
      success: 'bg-semantic-success/15 text-semantic-success border border-semantic-success/20 shadow-[0_0_8px_rgba(16,185,129,0.15)]',
      warning: 'bg-semantic-warning/15 text-semantic-warning border border-semantic-warning/20 shadow-[0_0_8px_rgba(245,158,11,0.15)]',
      error: 'bg-semantic-error/15 text-semantic-error border border-semantic-error/20 shadow-[0_0_8px_rgba(239,68,68,0.15)]',
      info: 'bg-semantic-info/15 text-semantic-info border border-semantic-info/20 shadow-[0_0_8px_rgba(59,130,246,0.15)]',
    };

    return (
      <div ref={ref} className={`${baseClasses} ${variantClasses[variant] || variantClasses.default} ${className}`} {...props} />
    );
  }
);
Badge.displayName = 'Badge';
