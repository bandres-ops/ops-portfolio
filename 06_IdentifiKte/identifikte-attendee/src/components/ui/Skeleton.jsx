import { forwardRef } from 'react';

export const Skeleton = forwardRef(({ className = '', ...props }, ref) => (
  <div 
    ref={ref}
    className={`animate-skeleton bg-surface-overlay rounded-md ${className}`} 
    {...props} 
  />
));
Skeleton.displayName = 'Skeleton';

export const SkeletonCard = forwardRef(({ className = '', ...props }, ref) => (
  <div 
    ref={ref}
    className={`animate-skeleton bg-surface-overlay rounded-xl h-24 ${className}`} 
    {...props} 
  />
));
SkeletonCard.displayName = 'SkeletonCard';
