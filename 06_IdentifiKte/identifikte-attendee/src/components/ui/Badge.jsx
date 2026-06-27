import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-12 font-medium transition-colors duration-fast ease-standard focus:outline-none select-none",
  {
    variants: {
      variant: {
        neutral: "bg-surface-overlay text-text-primary",
        success: "bg-state-success/10 text-state-success border border-state-success/20",
        warning: "bg-state-warning/10 text-state-warning border border-state-warning/20",
        error: "bg-state-error/10 text-state-error border border-state-error/20",
        brand: "bg-brand-primary/10 text-brand-primary border border-brand-primary/20",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export function Badge({ className, variant, ...props }) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
