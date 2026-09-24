import { LoadingState } from './Loader';
import { ChartSkeleton, MapSkeleton, PageSkeleton } from './Skeleton';

export const PageLoader = ({ text = 'Cargando…', detail = 'Estamos preparando esta vista.', showSkeleton = false, variant = 'page', fullScreen = false, className = '' }) => (
  <section className={`flex w-full flex-col justify-center px-5 py-10 ${fullScreen ? 'min-h-[100dvh]' : 'min-h-[400px]'} ${className}`} aria-label={text}>
    <LoadingState message={text} detail={detail} size="xl" prominent className="relative z-10" />
    {showSkeleton && variant === 'chart' ? <ChartSkeleton className="mx-auto mt-4 w-full max-w-5xl opacity-75" /> : null}
    {showSkeleton && variant === 'map' ? <MapSkeleton className="mx-auto mt-4 w-full max-w-5xl opacity-75" /> : null}
    {showSkeleton && variant === 'page' ? <PageSkeleton className="mt-4 opacity-75" /> : null}
  </section>
);
