import { forwardRef, useId, useState } from 'react';

export const Input = forwardRef(
  ({ className = '', error, helperText, leftIcon, disabled, label, onChange, onBlur, ...props }, ref) => {
    const defaultId = useId();
    const inputId = props.id || `input-${defaultId}`;
    
    const [isTouched, setIsTouched] = useState(false);
    const [localError, setLocalError] = useState('');

    const baseClasses =
      'flex h-11 w-full rounded-lg border bg-surface-elevated hover:bg-surface-base focus:bg-surface-base px-4 py-2 text-[15px] text-text-primary placeholder:text-text-tertiary transition-all duration-300 ease-out outline-none disabled:cursor-not-allowed disabled:opacity-50 shadow-sm';

    const activeError = error || localError;

    const stateClasses = activeError
      ? 'border-semantic-error focus:border-semantic-error focus:ring-4 focus:ring-semantic-error/20'
      : 'border-border-default hover:border-border-strong hover:shadow focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10';

    const iconPadding = leftIcon ? 'pl-10' : '';

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="text-sm font-semibold text-text-primary">
            {label}
            {props.required && <span className="text-semantic-error ml-1" aria-hidden="true">*</span>}
          </label>
        )}
        <div className="relative w-full">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            className={`${baseClasses} ${stateClasses} ${iconPadding} ${className}`}
            aria-invalid={!!activeError}
            aria-describedby={activeError ? `${inputId}-error` : (helperText ? `${inputId}-helper` : undefined)}
            onChange={(e) => {
              if (isTouched) {
                setLocalError(e.target.validationMessage);
              }
              if (onChange) onChange(e);
            }}
            onBlur={(e) => {
              setIsTouched(true);
              setLocalError(e.target.validationMessage);
              if (onBlur) onBlur(e);
            }}
            {...props}
          />
        </div>
        {activeError ? (
          <p id={`${inputId}-error`} role="alert" className="mt-0.5 text-sm text-semantic-error font-medium">
            {activeError}
          </p>
        ) : helperText ? (
          <p id={`${inputId}-helper`} className="mt-0.5 text-sm text-text-tertiary">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';
