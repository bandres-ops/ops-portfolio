import { useEffect, useRef } from 'react';

export const Dialog = ({ isOpen, onClose, title, description, children, className = '' }) => {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    
    // Guardar el elemento que tenA-a el foco antes de abrir el modal
    previousFocusRef.current = document.activeElement;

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

        // Si presionamos Shift + Tab
        if (e.shiftKey) {
          if (document.activeElement === firstElement || !dialogRef.current.contains(document.activeElement)) {
            lastElement.focus();
            e.preventDefault();
          }
        } 
        // Si presionamos solo Tab
        else {
          if (document.activeElement === lastElement || !dialogRef.current.contains(document.activeElement)) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    
    // Auto-focus al primer elemento
    requestAnimationFrame(() => {
      const focusableElements = getFocusableElements();
      if (focusableElements.length > 0) {
        focusableElements[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      // Restaurar foco
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        // En un timeout muy corto para evitar conflictos con desmontajes
        setTimeout(() => {
           previousFocusRef.current.focus();
        }, 0);
      }
    };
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
        aria-describedby={description ? 'dialog-description' : undefined}
        className={`relative z-10 w-full ${className || 'max-w-lg'} max-h-[calc(100dvh-2rem)] overscroll-contain overflow-y-auto rounded-2xl border border-border bg-background p-5 shadow-2xl transition-[opacity,transform] duration-fast ease-standard outline-none sm:p-6`}
      >
        {title && (
          <h2 id="dialog-title" className="text-xl font-semibold mb-4 text-text-primary tracking-tight">
            {title}
          </h2>
        )}
        {description && (
          <p id="dialog-description" className="text-sm text-text-secondary mb-4">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
};
