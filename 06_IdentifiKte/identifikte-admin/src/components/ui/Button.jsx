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
      'inline-flex items-center justify-center font-semibold tracking-normal transition-[background-color,border-color,color,box-shadow,opacity] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base disabled:opacity-40 disabled:pointer-events-none disabled:cursor-not-allowed border border-transparent';

    const variantClasses = {
      primary:
        'bg-brand-primary text-on-brand hover:brightness-110 active:brightness-95',
      secondary:
        'bg-input-background text-text-primary border-border hover:bg-surface-hover hover:border-border-strong',
      ghost:
        'bg-transparent text-text-secondary hover:text-text-primary hover:bg-surface-hover border-transparent',
      outline:
        'bg-transparent text-text-primary border-border hover:bg-surface-hover hover:border-border-strong',
      destructive:
        'bg-danger text-white hover:bg-semantic-error/90',
      danger:
        'bg-semantic-error/10 text-danger border-semantic-error/20 hover:bg-semantic-error/20',
    };

    const sizeClasses = {
      compact: 'min-h-10 px-3 text-xs rounded-lg gap-1.5',
      default: 'min-h-11 px-4 text-sm rounded-[10px] gap-2',
      large: 'h-12 px-6 text-base rounded-xl gap-2.5',
    };

    const loadingSpinner = (
      <svg
        className="animate-spin w-4 h-4"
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
