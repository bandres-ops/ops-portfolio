import { forwardRef } from 'react';

export const Button = forwardRef(
  (
    {
      className = '',
      variant = 'primary',
      size = 'default',
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref
  ) => {
    const baseClasses =
      'inline-flex items-center justify-center rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow,opacity,transform] duration-fast ease-standard outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none';

    const variantClasses = {
      primary:
        'bg-brand-primary text-text-inverse hover:bg-brand-accent active:bg-brand-primary border border-transparent shadow-sm',
      secondary:
        'bg-surface-elevated text-text-primary hover:bg-surface-overlay active:bg-surface-sunken border border-border shadow-sm',
      ghost:
        'bg-transparent text-text-primary hover:bg-surface-elevated active:bg-surface-overlay border border-transparent',
      destructive:
        'bg-danger text-text-inverse hover:opacity-90 active:opacity-100 border border-transparent shadow-sm',
      danger:
        'bg-danger text-text-inverse hover:opacity-90 active:opacity-100 border border-transparent shadow-sm',
    };

    const sizeClasses = {
      compact: 'min-h-10 px-3 text-sm gap-2',
      default: 'min-h-11 px-4 text-base gap-2',
    };

    const loadingSpinner = (
      <svg
        className="animate-spin w-4 h-4"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        ></circle>
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        ></path>
      </svg>
    );

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={`${baseClasses} ${variantClasses[variant] || variantClasses.primary} ${sizeClasses[size] || sizeClasses.default} ${className}`}
        {...props}
      >
        {isLoading && loadingSpinner}
        {!isLoading && leftIcon}
        <span className={isLoading ? 'opacity-0' : 'opacity-100'}>{children}</span>
        {!isLoading && rightIcon}
      </button>
    );
  }
);
Button.displayName = 'Button';
