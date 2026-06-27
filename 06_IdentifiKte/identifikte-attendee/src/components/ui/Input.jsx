import React from 'react';
import { cn } from '../../utils/cn';

export const Input = React.forwardRef(({ className, type, error, helperText, label, icon: Icon, id, ...props }, ref) => {
  const inputId = id || React.useId();
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="flex flex-col gap-2 w-full">
      {label && <label htmlFor={inputId} className="text-14 font-medium text-text-primary">{label}</label>}
      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none">
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>
        )}
        <input
          id={inputId}
          type={type}
          className={cn(
            "flex h-[40px] w-full rounded-8 border bg-surface-base px-3 py-2 text-16 text-text-primary transition-colors duration-fast ease-standard placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
            Icon && "pl-10",
            error 
              ? "border-state-error focus-visible:ring-state-error" 
              : "border-border-default focus-visible:ring-border-focus focus-visible:border-border-focus",
            className
          )}
          ref={ref}
          aria-invalid={!!error}
          aria-describedby={cn(error && errorId, helperText && helperId) || undefined}
          {...props}
        />
      </div>
      {(error || helperText) && (
        <div className="text-12 min-h-[16px]">
          {error ? (
            <p id={errorId} className="text-state-error m-0" role="alert">{error}</p>
          ) : helperText ? (
            <p id={helperId} className="text-text-secondary m-0">{helperText}</p>
          ) : null}
        </div>
      )}
    </div>
  );
});
Input.displayName = "Input";
