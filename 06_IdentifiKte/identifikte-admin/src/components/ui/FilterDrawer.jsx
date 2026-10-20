import React, { useEffect, useRef } from 'react';
import { X, SlidersHorizontal } from 'lucide-react';
import { Button } from './Button';

/**
 * FilterDrawer — Slide-in panel for filters.
 *
 * @param {boolean} isOpen
 * @param {function} onClose
 * @param {function} onApply
 * @param {function} onClear
 * @param {ReactNode} children - Filter form content
 * @param {string} title
 */
export const FilterDrawer = ({ isOpen, onClose, onApply, onClear, children, title = 'Filtros' }) => {
  const drawerRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const focusableElements = () => Array.from(drawerRef.current?.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    ) || []).filter((element) => !element.disabled && element.tabIndex !== -1);
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (event.key !== 'Tab') return;
      const items = focusableElements();
      if (!items.length) {
        event.preventDefault();
        drawerRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !drawerRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !drawerRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    requestAnimationFrame(() => (focusableElements()[0] || drawerRef.current)?.focus());
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused instanceof HTMLElement) setTimeout(() => previouslyFocused.focus(), 0);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="relative flex h-dvh max-h-dvh min-h-0 w-full max-w-sm flex-col overflow-hidden border-l border-border bg-background shadow-2xl drawer-enter"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-border-subtle p-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={18} className="text-text-muted" />
            <h3 className="text-base font-semibold text-text-primary">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {children}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center gap-3 border-t border-border-subtle p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {onClear && (
            <Button variant="ghost" onClick={onClear} className="flex-1">
              Limpiar
            </Button>
          )}
          {onApply && (
            <Button variant="primary" onClick={() => { onApply(); onClose(); }} className="flex-1">
              Aplicar filtros
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * FilterChip — Shows an active filter as a removable chip.
 */
export const FilterChip = ({ label, value, onRemove }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-input-background text-text-secondary border border-border">
    <span className="text-text-muted">{label}:</span>
    <span className="text-text-primary">{value}</span>
    {onRemove && (
      <button onClick={onRemove} className="ml-0.5 text-text-muted hover:text-text-primary transition-colors">
        <X size={12} />
      </button>
    )}
  </span>
);

FilterDrawer.displayName = 'FilterDrawer';
FilterChip.displayName = 'FilterChip';
