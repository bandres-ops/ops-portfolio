import { forwardRef } from 'react';

export const Chip = forwardRef(
  ({ className = '', active = false, onRemove, children, ...props }, ref) => {
    const baseClasses =
      'inline-flex items-center justify-center rounded-full border px-3 py-1 text-sm font-medium transition-all duration-fast ease-standard outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none gap-2';

    const stateClasses = active
      ? 'bg-brand-primary text-text-inverse border-transparent'
      : 'bg-surface-elevated text-text-primary border-border-default hover:bg-surface-overlay';

    return (
      <button ref={ref} className={`${baseClasses} ${stateClasses} ${className}`} {...props}>
        {children}
        {onRemove && (
          <span
            className="rounded-full hover:bg-neutral-500/20 p-0.5 inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-1 focus:ring-current"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            role="button"
            aria-label="Remove"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </span>
        )}
      </button>
    );
  }
);
Chip.displayName = 'Chip';
