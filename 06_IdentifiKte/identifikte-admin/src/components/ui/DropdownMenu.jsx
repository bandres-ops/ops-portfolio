import { cloneElement, useState, useRef, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';

export const DropdownMenu = ({ 
  trigger, 
  children, 
  align = 'right' 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);
  const menuId = useId();
  const [coords, setCoords] = useState({ left: 0, top: 0 });

  const updatePosition = useCallback(() => {
    if (isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const dropdownWidth = 224; // w-56 is 224px
      
      let left = rect.left;
      if (align === 'right') {
        left = rect.right - dropdownWidth;
      }
      
      setCoords({
        left: Math.min(Math.max(8, left), window.innerWidth - dropdownWidth - 8),
        top: rect.bottom + 4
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
      window.requestAnimationFrame(() => dropdownRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus());
      document.addEventListener('mousedown', handleClickOutside);
      const handleEscape = (event) => {
        if (event.key === 'Escape') {
          setIsOpen(false);
          triggerRef.current?.querySelector('button, [role="button"]')?.focus();
        }
      };
      document.addEventListener('keydown', handleEscape);
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true); // true for capturing scroll events from containers
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleEscape);
        window.removeEventListener('resize', updatePosition);
        window.removeEventListener('scroll', updatePosition, true);
      };
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  const handleMenuKeyDown = (event) => {
    const items = [...(dropdownRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const index = items.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.querySelector('button, [role="button"]')?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index <= 0 ? items.length - 1 : index - 1);
      items[nextIndex]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const triggerElement = cloneElement(trigger, {
    'aria-haspopup': 'menu',
    'aria-expanded': isOpen,
    'aria-controls': menuId,
    onClick: (event) => {
      trigger.props.onClick?.(event);
      if (!event.defaultPrevented) setIsOpen((value) => !value);
    },
    onKeyDown: (event) => {
      trigger.props.onKeyDown?.(event);
      if (!event.defaultPrevented && event.key === 'ArrowDown') {
        event.preventDefault();
        setIsOpen(true);
      }
    },
  });

  return (
    <>
      <div className="relative inline-block text-left" ref={triggerRef}>
        {triggerElement}
      </div>

      {isOpen && typeof document !== 'undefined' && createPortal(
        <div 
          ref={dropdownRef}
          id={menuId}
          style={{ left: coords.left, top: coords.top }}
          className="fixed z-[9999] w-56 rounded-xl border border-border shadow-premium bg-background focus:outline-none overflow-hidden transition-opacity duration-fast ease-entrance"
          role="menu"
          aria-orientation="vertical"
          onKeyDown={handleMenuKeyDown}
        >
          <div className="py-1" role="none" onClick={() => {
            setIsOpen(false);
            window.setTimeout(() => {
              if (document.activeElement === document.body) triggerRef.current?.querySelector('button, [role="button"]')?.focus();
            }, 0);
          }}>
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
      className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-inset ${disabled ? 'opacity-50 cursor-not-allowed text-text-muted' : 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary transition-colors'}`}
      role="menuitem"
    >
      {icon && <span aria-hidden="true" className="text-text-muted shrink-0">{icon}</span>}
      <span className="font-medium">{children}</span>
    </button>
  );
};
