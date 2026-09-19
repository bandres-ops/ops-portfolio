import React, { useState, useRef, useEffect, useId } from 'react';
import { cn } from '../../utils/cn';

export const Select = React.forwardRef(({ className, options, value, onChange, placeholder = "Seleccionar…", disabled, error, helperText, id, label, required, ...props }, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  
  const [, setIsTouched] = useState(false);
  const [localError, setLocalError] = useState('');
  
  const defaultId = useId();
  const selectId = id || `select-${defaultId}`;

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        if (isOpen) {
           setIsOpen(false);
           setIsTouched(true);
           if (required && (!value || value === '')) {
             setLocalError('Este campo es obligatorio.');
           } else {
             setLocalError('');
           }
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, required, value]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setIsTouched(true);
    }
    if (e.key === 'Enter' || e.key === ' ') {
      setIsOpen((prev) => !prev);
      e.preventDefault();
    }
  };

  const selectedOption = options.find((opt) => opt.value === value);
  
  const activeError = error || localError;

  return (
    <div ref={containerRef} className="relative w-full flex flex-col gap-1.5">
      {label && <label htmlFor={selectId} className="text-sm font-semibold text-text-primary">{label}{required && <span className="ml-1 text-danger" aria-hidden="true">*</span>}</label>}
      <button
        ref={ref}
        type="button"
        id={selectId}
        disabled={disabled}
        onClick={() => {
           if (!disabled) setIsOpen(!isOpen);
        }}
        onBlur={() => {
           setIsTouched(true);
           if (required && (!value || value === '')) {
             setLocalError('Este campo es obligatorio.');
           } else {
             setLocalError('');
           }
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex min-h-11 w-full items-center justify-between rounded-lg border bg-input-background px-3.5 py-2 text-base text-text-primary transition-[background-color,border-color,color,box-shadow] duration-fast ease-standard focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
          activeError 
            ? "border-semantic-error focus-visible:ring-semantic-error" 
            : "border-border focus-visible:ring-border-focus focus-visible:border-border-focus",
          className
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-invalid={!!activeError}
        aria-describedby={activeError ? `${selectId}-error` : (helperText ? `${selectId}-helper` : undefined)}
        {...props}
      >
        <span className={cn("truncate", !selectedOption && "text-text-secondary")}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg className="w-4 h-4 text-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="miter" aria-hidden="true">
          <path d="M6 9 L12 15 L18 9" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] z-[99] mt-1 max-h-60 w-full overflow-auto overscroll-contain rounded-lg border border-border bg-surface-elevated shadow-xl">
          <ul role="listbox" className="p-1">
            {options.map((option) => (
              <li
                key={option.value}
                role="option"
                aria-selected={value === option.value}
              >
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                    setIsTouched(true);
                    setLocalError(required && (!option.value || option.value === '') ? 'Este campo es obligatorio.' : '');
                  }}
                  className={cn(
                    "relative flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm outline-none transition-colors duration-fast ease-standard hover:bg-surface-overlay focus-visible:bg-surface-overlay focus-visible:ring-2 focus-visible:ring-brand-primary",
                    value === option.value ? "bg-surface text-brand-primary font-medium" : "text-text-primary"
                  )}
                >{option.label}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      
      {activeError ? (
        <p id={`${selectId}-error`} role="alert" className="mt-0.5 text-sm text-danger font-medium">
          {activeError}
        </p>
      ) : helperText ? (
        <p id={`${selectId}-helper`} className="mt-0.5 text-sm text-text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
Select.displayName = "Select";
