import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export const DropdownMenu = ({ 
  trigger, 
  children, 
  align = 'right' 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [coords, setCoords] = useState({ left: 0, top: 0 });

  const updatePosition = useCallback(() => {
    if (isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const dropdownWidth = 224; // w-56 is 224px
      
      let left = rect.left + window.scrollX;
      if (align === 'right') {
        left = rect.right + window.scrollX - dropdownWidth;
      }
      
      setCoords({
        left: Math.max(8, left), // Keep it somewhat on screen
        top: rect.bottom + window.scrollY + 4
      });
    }
  }, [isOpen, align]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target) &&
          triggerRef.current && !triggerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    
    if (isOpen) {
      updatePosition();
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true); // true for capturing scroll events from containers
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  return (
    <>
      <div className="relative inline-block text-left" ref={triggerRef}>
        <div onClick={() => setIsOpen(!isOpen)} className="cursor-pointer">
          {trigger}
        </div>
      </div>

      {isOpen && typeof document !== 'undefined' && createPortal(
        <div 
          ref={dropdownRef}
          style={{ left: coords.left, top: coords.top }}
          className="absolute z-[9999] w-56 rounded-xl border border-border shadow-premium bg-background focus:outline-none overflow-hidden transition-opacity duration-fast ease-entrance"
          role="menu"
          aria-orientation="vertical"
        >
          <div className="py-1" role="none" onClick={() => setIsOpen(false)}>
            {children}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export const DropdownItem = ({ children, onClick, icon, disabled }) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 ${disabled ? 'opacity-50 cursor-not-allowed text-text-muted' : 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary transition-colors'}`}
      role="menuitem"
    >
      {icon && <span className="text-text-muted shrink-0">{icon}</span>}
      <span className="font-medium">{children}</span>
    </button>
  );
};
