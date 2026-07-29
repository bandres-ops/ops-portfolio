import React from 'react';
import { cn } from '../../utils/cn';

// Shell container for rendering D3/Recharts without visual layout shifts
export const ChartWrapper = React.forwardRef(({ className, children, title, ...props }, ref) => {
  return (
    <div ref={ref} className={cn("flex flex-col w-full h-full bg-surface-base border border-border-subtle rounded-12 p-4", className)} {...props}>
      {title && <h4 className="text-14 font-medium text-text-secondary mb-4">{title}</h4>}
      <div className="flex-1 w-full relative">
        {/* The actual chart library renders here. We constrain animations from the parent */}
        <div className="absolute inset-0 [&_.animated]:transition-all [&_.animated]:duration-slow [&_.animated]:ease-standard">
          {children}
        </div>
      </div>
    </div>
  );
});
ChartWrapper.displayName = "ChartWrapper";

// Shell container for Calendar grid
export const CalendarWrapper = React.forwardRef(({ className, children, ...props }, ref) => {
  return (
    <div ref={ref} className={cn("p-4 bg-surface-base border border-border-default rounded-12", className)} {...props}>
      {/* Calendar navigation and grid goes here. Highlight transitions map to motion tokens. */}
      <div className="w-full [&_.selected]:bg-brand-primary [&_.selected]:text-text-primary [&_.selected]:transition-colors [&_.selected]:duration-fast [&_.selected]:ease-standard">
        {children}
      </div>
    </div>
  );
});
CalendarWrapper.displayName = "CalendarWrapper";

// Shell container for QR Scanner
export const QrScannerWrapper = React.forwardRef(({ className, status = "idle", children, ...props }, ref) => {
  return (
    <div ref={ref} className={cn("relative w-full aspect-square overflow-hidden rounded-16 bg-surface-overlay", className)} {...props}>
      {/* Viewport for camera */}
      {children}
      
      {/* Overlay frame */}
      <div className="absolute inset-0 border-[40px] border-surface-base/80 pointer-events-none" />
      
      {/* Status Indicators mapping strictly to motion tokens */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className={cn(
          "w-48 h-48 border-2 rounded-12 transition-colors duration-fast ease-standard",
          status === "idle" && "border-text-secondary/50",
          status === "scanning" && "border-brand-primary animate-skeleton",
          status === "success" && "border-state-success bg-state-success/20",
          status === "error" && "border-state-error animate-shake"
        )} />
      </div>
    </div>
  );
});
QrScannerWrapper.displayName = "QrScannerWrapper";
