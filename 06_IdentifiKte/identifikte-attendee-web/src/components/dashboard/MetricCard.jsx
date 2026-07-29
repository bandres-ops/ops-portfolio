import React, { useEffect, useRef, memo } from 'react';
import { cn } from '../../utils/cn';
import { cva } from 'class-variance-authority';

const metricVariants = cva(
  "flex flex-col col-span-4 md:col-span-2 lg:col-span-3 gap-1 p-4 rounded-8 border bg-surface-base shadow-1 transition-colors duration-fast",
  {
    variants: {
      variant: {
        default: "border-border-subtle text-text-primary",
        critical: "border-state-error/30 bg-state-error/5 text-state-error",
        neutral: "border-border-default bg-surface-overlay text-text-secondary",
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

// High density card optimized for quick scanning and numeric morphing
export const MetricCard = memo(({ title, value, delta, variant, sparkline: Sparkline, className }) => {
  const valueRef = useRef(null);
  
  // Real-time flash effect when value changes without full layout reflow
  useEffect(() => {
    if (valueRef.current) {
      valueRef.current.classList.add('text-brand-primary');
      const timer = setTimeout(() => {
        if(valueRef.current) valueRef.current.classList.remove('text-brand-primary');
      }, 120); // duration-fast
      return () => clearTimeout(timer);
    }
  }, [value]);

  return (
    <div className={cn(metricVariants({ variant, className }))}>
      <div className="flex items-center justify-between">
        <span className="text-12 font-medium text-text-tertiary truncate">{title}</span>
        {delta !== undefined && (
          <span className={cn("text-12 font-medium flex items-center gap-1", 
            delta > 0 ? "text-state-success" : delta < 0 ? "text-state-error" : "text-text-secondary"
          )}>
            {delta > 0 ? '↑' : delta < 0 ? '↓' : '−'} {Math.abs(delta)}%
          </span>
        )}
      </div>
      
      <div className="flex items-end justify-between mt-1">
        <span ref={valueRef} className="text-30 font-semibold leading-36 transition-colors duration-fast ease-standard">
          {value}
        </span>
        {Sparkline && (
          <div className="w-16 h-8 ml-2 pointer-events-none opacity-80">
            <Sparkline />
          </div>
        )}
      </div>
    </div>
  );
});
