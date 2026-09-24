import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export const Dialog = ({ isOpen, onClose, title, description, children, className = '', size = 'default' }) => {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusableElements = () => {
      if (!dialogRef.current) return [];
      return Array.from(dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )).filter(el => !el.hasAttribute('disabled') && !el.getAttribute('aria-hidden') && el.tabIndex !== -1);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
      
      if (e.key === 'Tab') {
        const focusableElements = getFocusableElements();
        
        if (focusableElements.length === 0) {
          e.preventDefault();
          return;
        }

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !dialogRef.current.contains(document.activeElement)) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement || !dialogRef.current.contains(document.activeElement)) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    
    requestAnimationFrame(() => {
      const focusableElements = getFocusableElements();
      if (focusableElements.length > 0) {
        focusableElements[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        setTimeout(() => {
           previousFocusRef.current.focus();
        }, 0);
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isDrawer = size === 'drawer';

  const sizeClasses = {
    small: 'max-w-md',
    default: 'max-w-lg',
    wide: 'max-w-2xl',
    full: 'max-w-4xl',
    drawer: '', // handled separately
  };

  if (isDrawer) {
    return (
      <div className="fixed inset-0 z-[9999] flex justify-end">
        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? "dialog-title" : undefined}
          tabIndex={-1}
          className={`relative w-full max-w-md bg-background border-l border-border shadow-2xl flex flex-col overflow-y-auto drawer-enter outline-none ${className}`}
        >
          {title && (
            <div className="flex items-center justify-between p-5 border-b border-border-subtle">
              <h2 id="dialog-title" className="text-base font-semibold text-text-primary">{title}</h2>
              <button
                onClick={onClose}
                className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors"
                aria-label="Cerrar"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              </button>
            </div>
          )}
          {description && (
            <p className="px-5 pt-3 text-sm text-text-secondary">{description}</p>
          )}
          <div className="flex-1 p-5 overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-modal-overlay flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-base ease-standard"
        onClick={onClose}
        aria-hidden="true"
      />
      
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? "dialog-title" : undefined}
        tabIndex={-1}
        className={`relative z-modal w-full ${sizeClasses[size] || sizeClasses.default} overflow-y-auto rounded-2xl border border-border-strong bg-background shadow-[0_28px_90px_rgba(0,0,0,0.52)] max-h-[90vh] outline-none ${className}`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-5 border-b border-border-subtle bg-background/95 px-6 py-5 backdrop-blur-md">
          <div className="min-w-0">
            {title && <h2 id="dialog-title" className="text-xl font-bold tracking-tight text-text-primary">{title}</h2>}
            {description && <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-secondary">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-transparent text-text-secondary transition-colors hover:border-border hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" aria-label="Cerrar">
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};
