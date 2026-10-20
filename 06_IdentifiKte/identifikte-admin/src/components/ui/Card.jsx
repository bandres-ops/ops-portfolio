import { forwardRef } from 'react';

export const Card = forwardRef(
  ({ className = '', elevated = false, hover = false, flush = false, ...props }, ref) => {
    const baseClasses = 'rounded-xl border bg-surface text-text-primary overflow-hidden';
    const borderClasses = elevated ? 'border-border-strong bg-surface-elevated shadow-sm' : 'border-border-subtle';
    const hoverClasses = hover ? 'hover:bg-surface-hover hover:border-border-strong transition-colors duration-150 cursor-pointer' : '';
    const paddingClasses = flush ? '' : '';

    return (
      <div ref={ref} className={`${baseClasses} ${borderClasses} ${hoverClasses} ${paddingClasses} ${className}`} {...props} />
    );
  }
);
Card.displayName = 'Card';

export const CardHeader = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`flex flex-col space-y-1 p-4 sm:p-5 ${className}`} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = forwardRef(
  ({ className = '', ...props }, ref) => (
    <h3 ref={ref} className={`font-semibold leading-none tracking-tight text-base ${className}`} {...props} />
  )
);
CardTitle.displayName = 'CardTitle';

export const CardContent = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`px-4 pb-4 sm:px-5 sm:pb-5 ${className}`} {...props} />
  )
);
CardContent.displayName = 'CardContent';
