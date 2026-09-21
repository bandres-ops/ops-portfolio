import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export function ReportSelect({ value, onChange, options, label, icon: Icon, className = '', disabled = false }) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find((option) => option.value === value) || options[0];

  const updateMenuPosition = () => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition({ top: rect.bottom + 8, left: rect.left, width: Math.max(rect.width, 184) });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const reposition = () => updateMenuPosition();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 text-left text-sm font-medium text-text-primary transition-colors hover:border-border-strong focus:border-brand-primary disabled:cursor-wait disabled:opacity-60"
      >
        {Icon && <Icon size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />}
        {selected?.dotClassName && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${selected.dotClassName}`} aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
        <ChevronDown size={16} className={`shrink-0 text-text-secondary transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-label={label}
          className="fixed z-[100] max-h-64 overflow-y-auto rounded-xl border border-border bg-surface-elevated p-1 shadow-2xl"
          style={menuPosition}
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => { onChange(option.value); setOpen(false); }}
                className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors ${isSelected ? 'bg-brand-primary/15 text-brand-primary' : 'text-text-primary hover:bg-surface-hover'}`}
              >
                {option.dotClassName && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${option.dotClassName}`} aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isSelected && <Check size={16} aria-hidden="true" />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}
