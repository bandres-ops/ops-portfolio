/**
 * StatStrip — Franja de métricas horizontal sin tarjetas individuales.
 * Reemplaza las múltiples StatCard por un bloque integrado con separadores.
 *
 * @param {Array} items - [{ label, value, icon?, color?, meta? }]
 *   color: 'default' | 'success' | 'warning' | 'error' | 'info' | 'metric'
 */
const colorMap = {
  default: 'text-text-primary',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
  info: 'text-info',
  metric: 'text-semantic-metric',
};

const iconBgMap = {
  default: 'bg-input-background text-text-secondary',
  success: 'bg-semantic-success/10 text-success',
  warning: 'bg-semantic-warning/10 text-warning',
  error: 'bg-semantic-error/10 text-danger',
  info: 'bg-semantic-info/10 text-info',
  metric: 'bg-semantic-metric/10 text-semantic-metric',
};

export const StatStrip = ({ items = [], className = '', compact = false }) => {
  if (!items.length) return null;

  return (
    <div className={`overflow-hidden rounded-xl border border-border-subtle bg-surface ${className}`}>
      <div data-compact={compact ? 'true' : 'false'} className={compact ? 'stat-strip-grid grid grid-cols-2 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-fr' : 'stat-strip-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-none xl:grid-flow-col xl:auto-cols-fr'}>
        {items.map((item, idx) => {
          const Icon = item.icon;
          const color = item.color || 'default';
          return (
            <div
              key={idx}
              title={item.title}
              className={`relative flex min-w-0 bg-transparent ${compact ? 'items-center gap-2.5 px-3 py-3 sm:px-4' : 'items-start gap-3 p-4 sm:p-5'}`}
            >
              {Icon && (
                <div className={`${compact ? 'hidden sm:flex h-8 w-8 items-center justify-center rounded-lg' : 'p-2 rounded-lg'} shrink-0 ${iconBgMap[color]}`}>
                  <Icon size={compact ? 16 : 18} strokeWidth={2} />
                </div>
              )}
              <div className="min-w-0">
                <div className={`${compact ? 'mb-0.5 text-xs' : 'mb-1 text-xs'} font-medium text-text-secondary whitespace-normal leading-4`}>
                  {item.label}
                </div>
                <div className={`${compact ? 'text-xl sm:text-2xl' : 'text-2xl'} financial-value min-w-0 font-bold tracking-tight leading-tight ${colorMap[color]} break-normal whitespace-pre-line ${item.valueClassName || ''}`}>
                  {item.value}
                </div>
                {item.meta && (
                  <div className={`${compact ? 'mt-1 text-xs' : 'mt-1.5 text-xs'} text-text-secondary whitespace-normal leading-4`}>{item.meta}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

StatStrip.displayName = 'StatStrip';
