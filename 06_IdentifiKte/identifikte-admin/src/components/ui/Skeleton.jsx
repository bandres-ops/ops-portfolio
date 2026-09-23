import { forwardRef } from 'react';

export const Skeleton = forwardRef(({ className = '', ...props }, ref) => <div ref={ref} aria-hidden="true" className={`identifikte-skeleton rounded-lg ${className}`} {...props} />);
Skeleton.displayName = 'Skeleton';

const CELL_WIDTHS = ['72%', '56%', '82%', '64%', '48%'];
export const TableSkeleton = ({ rows = 5, columns = 4, label = 'Actualizando tabla…' }) => (
  <div className="w-full" role="status" aria-label={label} aria-busy="true">
    <div className="mb-3 grid gap-4 border-b border-border-subtle px-1 pb-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{Array.from({ length: columns }).map((_, index) => <Skeleton key={`header-${index}`} className="h-3.5 w-2/3 opacity-70" />)}</div>
    <div className="divide-y divide-border-subtle/70">{Array.from({ length: rows }).map((_, rowIndex) => <div key={`row-${rowIndex}`} className="grid items-center gap-4 px-1 py-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{Array.from({ length: columns }).map((__, columnIndex) => <div key={`cell-${rowIndex}-${columnIndex}`} className="space-y-2"><Skeleton className="h-3.5" style={{ width: CELL_WIDTHS[(rowIndex + columnIndex) % CELL_WIDTHS.length] }} />{columnIndex === 0 ? <Skeleton className="h-2.5 w-2/5 opacity-60" /> : null}</div>)}</div>)}</div>
  </div>
);

export const ChartSkeleton = ({ className = '', label = 'Actualizando reporte…' }) => (
  <div className={`relative min-h-56 overflow-hidden rounded-xl border border-border-subtle bg-surface/65 p-5 ${className}`} role="status" aria-label={label} aria-busy="true">
    <div className="flex items-start justify-between gap-5"><div className="space-y-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-24 opacity-60" /></div><Skeleton className="h-8 w-24 rounded-full" /></div>
    <div className="mt-8 flex h-32 items-end gap-3 border-b border-l border-border-subtle px-4">{[42, 68, 54, 88, 63, 76, 48, 82].map((height, index) => <Skeleton key={index} className="flex-1 rounded-b-none" style={{ height: `${height}%` }} />)}</div>
  </div>
);

export const MapSkeleton = ({ className = '' }) => (
  <div className={`relative min-h-72 overflow-hidden rounded-xl border border-border-subtle bg-surface/60 ${className}`} aria-hidden="true">
    <div className="absolute inset-0 opacity-55" style={{ backgroundImage: 'linear-gradient(to right, var(--color-border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border-subtle) 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
    <Skeleton className="absolute left-[18%] top-[26%] h-8 w-8 rounded-full" /><Skeleton className="absolute right-[22%] top-[38%] h-6 w-6 rounded-full" /><Skeleton className="absolute bottom-[22%] left-[48%] h-9 w-9 rounded-full" />
    <div className="absolute bottom-4 left-4 right-4 flex gap-3"><Skeleton className="h-12 flex-1" /><Skeleton className="h-12 w-28" /></div>
  </div>
);

export const PageSkeleton = ({ className = '' }) => (
  <div className={`mx-auto w-full max-w-5xl ${className}`} aria-hidden="true"><div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-24 md:col-span-2" /><Skeleton className="h-24" /></div><div className="mt-4 grid gap-4 md:grid-cols-[1.6fr_1fr]"><div className="space-y-3 rounded-xl border border-border-subtle p-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-4/5" /></div><div className="rounded-xl border border-border-subtle p-4"><Skeleton className="h-5 w-28" /><div className="mt-5 flex h-32 items-end gap-2">{[45, 72, 58, 90, 64].map((height, index) => <Skeleton key={index} className="flex-1 rounded-b-none" style={{ height: `${height}%` }} />)}</div></div></div></div>
);
