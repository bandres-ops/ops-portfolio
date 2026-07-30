import { forwardRef } from 'react';

export const Skeleton = forwardRef(({ className = '', ...props }, ref) => (
  <div 
    ref={ref}
    className={`animate-pulse bg-surface-overlay/80 rounded-lg ${className}`} 
    {...props} 
  />
));
Skeleton.displayName = 'Skeleton';

export const TableSkeleton = ({ rows = 5, columns = 4 }) => {
  return (
    <div className="w-full">
      {/* Header Skeleton */}
      <div className="flex border-b border-border-subtle pb-4 mb-4 gap-4">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={`header-${i}`} className="h-5 flex-1 opacity-60" />
        ))}
      </div>
      
      {/* Rows Skeleton */}
      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={`row-${rowIdx}`} className="flex items-center gap-4 py-2 border-b border-border-subtle/50">
            {Array.from({ length: columns }).map((_, colIdx) => (
              <div key={`cell-${rowIdx}-${colIdx}`} className="flex-1 flex flex-col gap-2">
                <Skeleton className={`h-4 w-[${Math.floor(Math.random() * 40) + 40}%]`} />
                {colIdx === 0 && <Skeleton className="h-3 w-1/3 opacity-50" />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
