import React, { useState, useRef, useEffect } from 'react';
import { cn } from '../../utils/cn';

export const Tooltip = ({ children, content, side = "top", delay = 200, className, ...props }) => {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef(null);

  const show = () => {
    timeoutRef.current = setTimeout(() => setIsVisible(true), delay);
  };

  const hide = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const positionClasses = {
    top: "bottom-full left-1/2 -translate-x-1/2 mb-2 animate-in fade-in-0 slide-in-from-bottom-1",
    bottom: "top-full left-1/2 -translate-x-1/2 mt-2 animate-in fade-in-0 slide-in-from-top-1",
    left: "right-full top-1/2 -translate-y-1/2 mr-2 animate-in fade-in-0 slide-in-from-right-1",
    right: "left-full top-1/2 -translate-y-1/2 ml-2 animate-in fade-in-0 slide-in-from-left-1"
  };

  return (
    <div 
      className="relative inline-flex" 
      onMouseEnter={show} 
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {isVisible && (
        <div 
          role="tooltip"
          className={cn(
            "absolute z-tooltip px-2 py-1 bg-surface-elevated text-text-primary text-12 font-medium rounded-4 shadow-2 border border-border-default whitespace-nowrap duration-fast ease-entrance pointer-events-none",
            positionClasses[side],
            className
          )}
          {...props}
        >
          {content}
        </div>
      )}
    </div>
  );
};
