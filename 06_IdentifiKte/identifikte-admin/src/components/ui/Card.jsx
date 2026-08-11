import { forwardRef } from 'react';

export const Card = forwardRef(
  ({ className = '', elevated = false, hover = false, ...props }, ref) => {
    const baseClasses = 'rounded-xl border bg-surface-overlay text-text-primary overflow-hidden';
    let elevationClasses = '';
    
    if (elevated) {
      elevationClasses = 'border-border-default shadow-none';
      if (hover) elevationClasses += ' hover:border-border-strong transition-colors duration-150 ease-out';
    } else {
      elevationClasses = 'border-border-default shadow-none';
      if (hover) elevationClasses += ' hover:border-border-strong transition-colors duration-150 ease-out';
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
    <h3 ref={ref} className={`font-bold leading-none tracking-tight text-xl ${className}`} {...props} />
  )
);
CardTitle.displayName = 'CardTitle';

export const CardContent = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`p-6 pt-0 ${className}`} {...props} />
  )
);
CardContent.displayName = 'CardContent';
