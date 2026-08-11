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

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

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
        className="relative w-full max-w-sm bg-surface-base border-l border-border-default shadow-2xl flex flex-col drawer-enter overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={18} className="text-text-tertiary" />
            <h3 className="text-base font-semibold text-text-primary">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 p-5 space-y-5">
          {children}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-border-subtle flex items-center gap-3">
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
  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-input text-text-secondary border border-border-default">
    <span className="text-text-tertiary">{label}:</span>
    <span className="text-text-primary">{value}</span>
    {onRemove && (
      <button onClick={onRemove} className="ml-0.5 text-text-tertiary hover:text-text-primary transition-colors">
        <X size={12} />
      </button>
    )}
  </span>
);

FilterDrawer.displayName = 'FilterDrawer';
FilterChip.displayName = 'FilterChip';
