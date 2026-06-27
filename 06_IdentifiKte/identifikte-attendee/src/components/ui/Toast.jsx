import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const toastVariants = cva(
  "flex items-center justify-between p-4 rounded-8 shadow-3 border w-full max-w-sm pointer-events-auto animate-in fade-in-0 slide-in-from-bottom-2 duration-base ease-entrance",
  {
    variants: {
      variant: {
        success: "bg-surface-elevated border-state-success/30 text-text-primary",
        error: "bg-surface-elevated border-state-error/30 text-text-primary",
        warning: "bg-surface-elevated border-state-warning/30 text-text-primary",
        info: "bg-surface-elevated border-state-info/30 text-text-primary",
      }
    },
    defaultVariants: {
      variant: "info"
    }
  }
);

export const Toast = React.forwardRef(({ className, variant, message, action, onClose, ...props }, ref) => (
  <div ref={ref} role="status" aria-live="polite" className={cn(toastVariants({ variant }), className)} {...props}>
    <div className="flex flex-col gap-1">
      <span className="text-14 font-medium">{message}</span>
    </div>
    <div className="flex items-center gap-2">
      {action && (
        <button className="text-14 font-medium text-brand-primary hover:text-brand-secondary transition-colors duration-fast focus:outline-none">
          {action}
        </button>
      )}
      {onClose && (
        <button onClick={onClose} aria-label="Close" className="text-text-secondary hover:text-text-primary transition-colors duration-fast focus:outline-none">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinecap="round">
            <path d="M6 6 L18 18 M18 6 L6 18" />
          </svg>
        </button>
      )}
    </div>
  </div>
));
Toast.displayName = "Toast";

// Toaster shell (where toasts would be portaled)
export const Toaster = ({ toasts = [] }) => {
  return (
    <div className="fixed bottom-0 right-0 z-toast flex flex-col gap-2 p-6 max-h-screen overflow-hidden pointer-events-none">
      {toasts.map((toast, i) => (
        <Toast key={i} {...toast} />
      ))}
    </div>
  );
};
