import { forwardRef } from 'react';

export const Input = forwardRef(
  ({ className = '', error, leftIcon, disabled, ...props }, ref) => {
    const baseClasses =
      'flex h-10 w-full rounded-md border bg-surface-base hover:bg-surface-elevated focus:bg-surface-base px-3 py-2 text-base text-text-primary placeholder:text-text-tertiary transition-colors duration-fast ease-standard outline-none disabled:cursor-not-allowed disabled:opacity-50';

    const stateClasses = error
      ? 'border-semantic-error focus:border-semantic-error focus:ring-1 focus:ring-semantic-error'
      : 'border-border-default hover:border-border-strong focus:border-brand-primary focus:ring-1 focus:ring-brand-primary';

    const iconPadding = leftIcon ? 'pl-10' : '';

    return (
      <div className="relative w-full">
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          disabled={disabled}
          className={`${baseClasses} ${stateClasses} ${iconPadding} ${className}`}
          aria-invalid={!!error}
          aria-describedby={error ? `${props.id}-error` : undefined}
          {...props}
        />
        {error && (
          <p id={`${props.id}-error`} className="mt-1 text-sm text-semantic-error font-medium">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';
