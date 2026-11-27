import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

export default function MapPopover({ open, anchorRef, onClose, label, className = '', children }) {
  const popoverRef = useRef(null);
  const [position, setPosition] = useState({ left: 8, top: 8, maxHeight: 320 });

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!open || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popover = popoverRef.current;
    const width = popover?.offsetWidth || 320;
    const height = popover?.offsetHeight || Math.min(window.innerHeight * 0.7, 420);
    const gutter = 12;
    const below = window.innerHeight - rect.bottom - gutter;
    const above = rect.top - gutter;
    const placeAbove = below < Math.min(height, 260) && above > below;
    const maxHeight = Math.max(160, Math.min(window.innerHeight - gutter * 2, placeAbove ? above : below));
    setPosition({
      left: Math.max(gutter, Math.min(rect.left, window.innerWidth - width - gutter)),
      top: placeAbove ? Math.max(gutter, rect.top - Math.min(height, maxHeight) - 8) : rect.bottom + 8,
      maxHeight,
    });
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const onPointerDown = (event) => {
      if (popoverRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorRef, onClose, open, updatePosition]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={label}
      style={{ left: position.left, top: position.top, maxHeight: position.maxHeight }}
      className={`fixed z-[1000] overflow-y-auto rounded-2xl border border-white/10 bg-[#07110D]/[.98] p-2 shadow-[0_24px_70px_rgba(0,0,0,.48)] backdrop-blur-xl ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}
