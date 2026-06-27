import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const cardVariants = cva(
  "rounded-12 border bg-surface-elevated text-text-primary transition-all duration-base ease-standard",
  {
    variants: {
      variant: {
        default: "border-border-subtle shadow-1",
        interactive: "border-border-subtle shadow-1 hover:shadow-2 hover:-translate-y-[2px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
        elevated: "border-border-default shadow-3",
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

export const Card = React.forwardRef(({ className, variant, as: Component = "div", ...props }, ref) => (
  <Component 
    ref={ref} 
    className={cn(cardVariants({ variant, className }))} 
    tabIndex={variant === 'interactive' ? 0 : undefined}
    role={variant === 'interactive' ? 'button' : undefined}
    {...props} 
  />
));
Card.displayName = "Card";

export const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
));
CardHeader.displayName = "CardHeader";

export const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

export const CardFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center p-6 pt-0", className)} {...props} />
));
CardFooter.displayName = "CardFooter";
