import { forwardRef } from 'react';

export const Card = forwardRef(
  ({ className = '', elevated = false, hover = false, ...props }, ref) => {
    const baseClasses = 'rounded-2xl border bg-surface-base text-text-primary overflow-hidden';
    let elevationClasses = '';
    
    if (elevated) {
      elevationClasses = 'border-border-subtle bg-surface-elevated shadow-premium';
      if (hover) elevationClasses += ' hover:shadow-premium-hover transition-all duration-slow ease-standard hover:-translate-y-1';
    } else {
      elevationClasses = 'shadow-sm border-border-default';
      if (hover) elevationClasses += ' hover:shadow-premium hover:border-border-strong transition-all duration-base ease-standard hover:-translate-y-0.5';
    }

    return (
      <div ref={ref} className={`${baseClasses} ${elevationClasses} ${className}`} {...props} />
    );
  }
);
Card.displayName = 'Card';

export const CardHeader = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`flex flex-col space-y-1.5 p-6 ${className}`} {...props} />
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
    <div ref={ref} className={`p-6 pt-0 ${className}`} {...props} />
  )
);
CardContent.displayName = 'CardContent';
