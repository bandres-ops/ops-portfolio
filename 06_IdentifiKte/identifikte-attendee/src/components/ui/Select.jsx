import React, { useState, useRef, useEffect } from 'react';
import { cn } from '../../utils/cn';

export const Select = React.forwardRef(({ className, options, value, onChange, placeholder = "Seleccionar...", disabled, error, id, ...props }, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') setIsOpen(false);
    if (e.key === 'Enter' || e.key === ' ') {
      setIsOpen((prev) => !prev);
      e.preventDefault();
    }
  };

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        ref={ref}
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-[40px] w-full items-center justify-between rounded-8 border bg-surface-base px-3 py-2 text-16 text-text-primary transition-all duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
          error 
            ? "border-state-error focus-visible:ring-state-error" 
            : "border-border-default focus-visible:ring-border-focus focus-visible:border-border-focus",
          className
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        {...props}
      >
        <span className={cn("truncate", !selectedOption && "text-text-secondary")}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg className="w-4 h-4 text-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="miter">
          <path d="M6 9 L12 15 L18 9" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute z-dropdown mt-1 max-h-60 w-full overflow-auto rounded-8 border border-border-default bg-surface-elevated shadow-2 animate-in fade-in-0 slide-in-from-top-1 duration-base ease-entrance">
          <ul role="listbox" className="p-1">
            {options.map((option) => (
              <li
                key={option.value}
                role="option"
                aria-selected={value === option.value}
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={cn(
                  "relative flex w-full cursor-pointer select-none items-center rounded-4 py-2 pl-3 pr-9 text-14 outline-none transition-colors duration-fast ease-standard hover:bg-surface-overlay focus:bg-surface-overlay",
                  value === option.value ? "bg-surface-overlay text-brand-primary font-medium" : "text-text-primary"
                )}
              >
                {option.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
});
Select.displayName = "Select";
