import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        primary: "bg-brand-primary text-text-primary hover:bg-brand-secondary",
        secondary: "bg-surface-elevated text-text-primary hover:bg-surface-overlay",
        ghost: "hover:bg-surface-overlay text-text-secondary hover:text-text-primary",
        destructive: "bg-state-error text-text-primary hover:opacity-90",
      },
      size: {
        default: "h-[40px] px-4 py-2 text-16",
        compact: "h-[32px] px-3 text-14",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export const Button = React.forwardRef(({ className, variant, size, loading, disabled, children, icon: Icon, ...props }, ref) => {
  return (
    <button
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      ref={ref}
      {...props}
    >
      {loading ? (
        <span className="animate-spinner w-4 h-4 rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="w-5 h-5" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
});
Button.displayName = "Button";
