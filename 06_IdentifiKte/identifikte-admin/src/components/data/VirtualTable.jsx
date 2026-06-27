import { useState, useRef, useEffect, memo } from 'react';

/**
 * A highly optimized, virtualized table implementation.
 * Assumes a fixed row height to calculate scroll window without layout trashing.
 */
export const VirtualTable = memo(({ 
  data = [], 
  columns = [], 
  rowHeight = 48, 
  containerHeight = 600,
  className = ''
}) => {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef(null);

  // Performance: Only handle passive scrolling, debounced rendering handled inherently by React batched updates 
  // but could be optimized further if needed. For now, pure React state update is usually fast enough for 60fps 
  // if DOM nodes are minimal.
  const handleScroll = (e) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  // The number of items that fit into the container plus a small buffer
  const visibleItemCount = Math.ceil(containerHeight / rowHeight) + 4;
  
  // The index of the first item to render
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
  
  // The index of the last item to render
  const endIndex = Math.min(data.length - 1, startIndex + visibleItemCount);

  // Slice the actual data
  const visibleData = data.slice(startIndex, endIndex + 1);

  // Total height of the scrollable container to preserve scrollbar size
  const totalHeight = data.length * rowHeight;

  return (
    <div className={`border border-border-default rounded-xl bg-surface-base overflow-hidden flex flex-col ${className}`}>
      {/* Header - Fixed */}
      <div className="flex border-b border-border-default bg-surface-elevated font-medium text-sm text-text-secondary">
        {columns.map((col, idx) => (
          <div 
            key={col.key || idx} 
            className="p-3 truncate" 
            style={{ width: col.width || `${100 / columns.length}%` }}
          >
            {col.header}
          </div>
        ))}
      </div>

      {/* Virtualized Body */}
      <div 
        ref={containerRef}
        className="overflow-y-auto relative"
        style={{ height: containerHeight }}
        onScroll={handleScroll}
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          {visibleData.map((row, index) => {
            const actualIndex = startIndex + index;
            const absoluteTop = actualIndex * rowHeight;
            
            return (
              <div 
                key={row.id || actualIndex}
                className="absolute left-0 right-0 flex border-b border-border-subtle hover:bg-surface-overlay transition-colors duration-instant items-center text-sm text-text-primary"
                style={{ 
                  height: rowHeight, 
                  transform: `translateY(${absoluteTop}px)`,
                  willChange: 'transform' // Hardware acceleration hint
                }}
              >
                {columns.map((col, colIdx) => (
                  <div 
                    key={colIdx} 
                    className="p-3 truncate whitespace-nowrap"
                    style={{ width: col.width || `${100 / columns.length}%` }}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

VirtualTable.displayName = 'VirtualTable';
