import { useState, useRef, useEffect } from 'react';

export const DropdownMenu = ({ 
  trigger, 
  children, 
  align = 'right' 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <div onClick={() => setIsOpen(!isOpen)} className="cursor-pointer">
        {trigger}
      </div>

      {isOpen && (
        <div 
          className={`absolute z-50 mt-2 w-56 rounded-xl border border-border-default shadow-premium bg-surface-base focus:outline-none overflow-hidden transition-all duration-fast ease-entrance ${align === 'right' ? 'origin-top-right right-0' : 'origin-top-left left-0'}`}
          role="menu"
          aria-orientation="vertical"
        >
          <div className="py-1" role="none" onClick={() => setIsOpen(false)}>
            {children}
          </div>
        </div>
      )}
    </div>
  );
};

export const DropdownItem = ({ children, onClick, icon, disabled }) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 ${disabled ? 'opacity-50 cursor-not-allowed text-text-tertiary' : 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary transition-colors'}`}
      role="menuitem"
    >
      {icon && <span className="text-text-tertiary shrink-0">{icon}</span>}
      <span className="font-medium">{children}</span>
    </button>
  );
};
