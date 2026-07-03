import { useEffect, useRef } from 'react';

export const Dialog = ({ isOpen, onClose, title, description, children, className = '' }) => {
  const dialogRef = useRef(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    
    // Focus Trap Implementation - Robust filtering for visible and enabled elements
    const focusableElements = Array.from(dialogRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )).filter(el => !el.hasAttribute('disabled') && !el.getAttribute('aria-hidden'));
    
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab') {
        if (focusableElements.length === 0) {
          e.preventDefault();
          return;
        }
        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    
    // Auto-focus the first element or the dialog itself
    // Use requestAnimationFrame to ensure the dialog is fully rendered before focusing
    requestAnimationFrame(() => {
      if (firstElement) {
        firstElement.focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-base ease-standard"
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Dialog Surface */}
      <div 
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? "dialog-title" : undefined}
        tabIndex={-1}
        className={`relative z-10 w-full ${className || 'max-w-lg'} bg-surface-base rounded-xl border border-border-default shadow-xl p-6 overflow-y-auto max-h-[90vh] transition-all duration-fast ease-entrance outline-none`}
      >
        {title && (
          <h2 id="dialog-title" className="text-xl font-semibold mb-1 text-text-primary tracking-tight">
            {title}
          </h2>
        )}
        {description && (
          <p className="text-sm text-text-secondary mb-4">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
};
