import React from 'react';
import { cn } from '../../utils/cn';

// Shell prepared to consume a virtualizer hook (e.g. TanStack react-virtual) 
// to render huge DOM nodes without collapsing layout.
export const VirtualTableWrapper = ({ 
  className,
  tableHeight = "600px",
  totalHeight,
  children
}) => {
  return (
    <div 
      className={cn("col-span-full w-full border border-border-subtle rounded-8 bg-surface-base overflow-hidden", className)}
    >
      {/* The scrollable virtual container */}
      <div 
        className="w-full overflow-auto relative" 
        style={{ height: tableHeight }}
      >
        {/* The inner container forces the exact total scroll height */}
        <div 
          className="w-full relative" 
          style={{ height: `${totalHeight}px` }}
        >
          {/* virtualRows will be absolutely positioned inside this container */}
          {children}
        </div>
      </div>
    </div>
  );
};
