import { forwardRef } from 'react';
import { IdentifikteLoaderMark } from './Loader';

export const Button = forwardRef(
  (
    {
      className = '',
      variant = 'primary',
      size = 'default',
      isLoading = false,
      loadingLabel = 'Guardando…',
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

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={`${baseClasses} ${variantClasses[variant] || variantClasses.primary} ${sizeClasses[size] || sizeClasses.default} ${className}`}
        {...props}
      >
        {isLoading ? <><IdentifikteLoaderMark size="xs" decorative /><span aria-live="polite">{loadingLabel}</span></> : <>{leftIcon}<span>{children}</span>{rightIcon}</>}
      </button>
    );
  }
);
Button.displayName = 'Button';
