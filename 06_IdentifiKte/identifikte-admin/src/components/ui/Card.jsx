import { forwardRef } from 'react';

export const Card = forwardRef(
  ({ className = '', elevated = false, hover = false, ...props }, ref) => {
    const baseClasses = 'rounded-[20px] border bg-surface-base text-text-primary overflow-hidden';
    let elevationClasses = '';
    
    if (elevated) {
      elevationClasses = 'border-border-subtle bg-surface-elevated shadow-premium';
      if (hover) elevationClasses += ' hover:shadow-premium-hover transition-all duration-300 ease-out hover:-translate-y-1.5';
    } else {
      elevationClasses = 'shadow-sm border-border-default';
      if (hover) elevationClasses += ' hover:shadow-lg hover:border-border-strong transition-all duration-300 ease-out hover:-translate-y-1';
    }

    return (
      <div ref={ref} className={`${baseClasses} ${elevationClasses} ${className}`} {...props} />
    );
  }
);
Card.displayName = 'Card';

export const CardHeader = forwardRef(
  ({ className = '', ...props }, ref) => (
    <div ref={ref} className={`flex flex-col space-y-2 p-8 ${className}`} {...props} />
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
    <div ref={ref} className={`p-8 pt-0 ${className}`} {...props} />
  )
);
CardContent.displayName = 'CardContent';
