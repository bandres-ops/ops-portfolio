import { forwardRef, useId, useState } from 'react';

export const Input = forwardRef(
  ({ className = '', error, helperText, leftIcon, disabled, label, onChange, onBlur, ...props }, ref) => {
    const defaultId = useId();
    const inputId = props.id || `input-${defaultId}`;
    
    const [isTouched, setIsTouched] = useState(false);
    const [localError, setLocalError] = useState('');

    const baseClasses =
      'flex h-10 w-full rounded-[10px] border bg-surface-input px-3.5 py-2 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-150 ease-out outline-none disabled:cursor-not-allowed disabled:opacity-40';

    const activeError = error || localError;

    const stateClasses = activeError
      ? 'border-semantic-error focus:border-semantic-error focus:ring-1 focus:ring-semantic-error/40'
      : 'border-border-input hover:border-text-tertiary focus:border-brand-green focus:ring-1 focus:ring-brand-green/30';

    const iconPadding = leftIcon ? 'pl-10' : '';

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="text-xs font-medium text-text-secondary uppercase tracking-wider">
            {label}
            {props.required && <span className="text-semantic-error ml-0.5" aria-hidden="true">*</span>}
          </label>
        )}
        <div className="relative w-full">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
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
          <p id={`${inputId}-error`} role="alert" className="text-xs text-semantic-error font-medium">
            {activeError}
          </p>
        ) : helperText ? (
          <p id={`${inputId}-helper`} className="text-xs text-text-tertiary">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';
