import { forwardRef } from 'react';

const SIZE_CLASSES = { xs: 'h-4 w-4', sm: 'h-6 w-6', md: 'h-10 w-10', lg: 'h-16 w-16', xl: 'h-28 w-28' };

export const IdentifikteLoaderMark = forwardRef(({ className = '', size = 'md', label = 'Cargando', decorative = false, ...props }, ref) => {
  const sizeClass = SIZE_CLASSES[size] || (typeof size === 'number' ? '' : SIZE_CLASSES.md);
  const inlineSize = typeof size === 'number' ? { width: size, height: size } : undefined;
  const safeClassName = className.replace(/\banimate-(?:spin|spinner)\b/g, '').trim();
  return (
    <svg ref={ref} viewBox="0 0 260 300" fill="none" className={`identifikte-loader-mark shrink-0 text-brand-primary ${sizeClass} ${safeClassName}`} style={inlineSize} role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : label} {...props}>
      <g className="identifikte-loader-fill" fill="currentColor"><circle cx="130" cy="67" r="27" /><rect x="108" y="105" width="44" height="126" rx="22" /><path d="M28 81c0-9 10-14 18-9l52 31v125l-52 31c-8 5-18-1-18-10V81Z" /><path d="M232 81c0-9-10-14-18-9l-52 31v125l52 31c8 5 18-1 18-10V81Z" /></g>
      <g className="identifikte-loader-trace" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"><circle cx="130" cy="67" r="27" pathLength="1" /><rect x="108" y="105" width="44" height="126" rx="22" pathLength="1" /><path d="M28 81c0-9 10-14 18-9l52 31v125l-52 31c-8 5-18-1-18-10V81Z" pathLength="1" /><path d="M232 81c0-9-10-14-18-9l-52 31v125l52 31c8 5 18-1 18-10V81Z" pathLength="1" /></g>
    </svg>
  );
});
IdentifikteLoaderMark.displayName = 'IdentifikteLoaderMark';
export const Loader = IdentifikteLoaderMark;

export const LoadingState = ({ message = 'Cargando…', detail, size = 'lg', compact = false, prominent = false, className = '' }) => (
  <div className={`flex flex-col items-center justify-center text-center ${compact ? 'gap-2 py-4' : 'gap-4 py-8'} ${className}`} role="status" aria-live="polite" aria-busy="true">
    <IdentifikteLoaderMark size={size} decorative />
    <div><p className={`${compact ? 'text-xs' : prominent ? 'text-lg' : 'text-sm'} font-semibold tracking-[-0.01em] text-text-primary`}>{message}</p>{detail ? <p className={`${prominent ? 'mt-2 text-sm' : 'mt-1 text-xs'} text-text-muted`}>{detail}</p> : null}</div>
  </div>
);
