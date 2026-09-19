import { forwardRef } from 'react';

export const Card = forwardRef(
  ({ className = '', elevated = false, ...props }, ref) => {
    const baseClasses = 'rounded-xl border bg-surface text-text-primary overflow-hidden';
    const elevationClasses = elevated
      ? 'shadow-md border-border-strong bg-surface-elevated'
      : 'shadow-none border-border';

    return (
      <div ref={ref} className={`${baseClasses} ${elevationClasses} ${className}`} {...props} />
    );
  }
);
Card.displayName = 'Card';

export const CardHeader = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`flex flex-col space-y-1.5 p-5 sm:p-6 ${className}`} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = forwardRef(
  ({ className = '', ...props }, ref) => (
    <h3 ref={ref} className={`font-semibold leading-none tracking-tight text-lg ${className}`} {...props} />
  )
);
CardTitle.displayName = 'CardTitle';

export const CardContent = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`p-5 pt-0 sm:p-6 sm:pt-0 ${className}`} {...props} />
  )
);
CardContent.displayName = 'CardContent';
