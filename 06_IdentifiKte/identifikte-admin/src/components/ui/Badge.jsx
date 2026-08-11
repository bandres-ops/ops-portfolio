import { forwardRef } from 'react';

export const Badge = forwardRef(
  ({ className = '', variant = 'default', ...props }, ref) => {
    const baseClasses = 'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase leading-none whitespace-nowrap';

    const variantClasses = {
      default: 'bg-surface-input text-text-secondary',
      success: 'bg-semantic-success/10 text-semantic-success',
      warning: 'bg-semantic-warning/10 text-semantic-warning',
      error: 'bg-semantic-error/10 text-semantic-error',
      info: 'bg-semantic-info/10 text-semantic-info',
      metric: 'bg-semantic-metric/10 text-semantic-metric',
    };

    return (
      <span ref={ref} className={`${baseClasses} ${variantClasses[variant] || variantClasses.default} ${className}`} {...props} />
    );
  }
);
Badge.displayName = 'Badge';
