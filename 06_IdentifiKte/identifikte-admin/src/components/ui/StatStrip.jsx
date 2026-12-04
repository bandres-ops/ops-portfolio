/**
 * StatStrip — KPI cards in the «Plano operativo» language.
 * Each metric is a card with a zone/semantic accent rule, a mono eyebrow label
 * and a large mono tabular figure. API is unchanged (drop-in).
 *
 * @param {Array} items - [{ label, value, icon?, color?, meta?, title?, valueClassName? }]
 *   color: 'default' | 'success' | 'warning' | 'error' | 'info' | 'metric'
 */
const valueColorMap = {
  default: 'text-text-primary',
  success: 'text-brand-text',
  warning: 'text-warning',
  error: 'text-danger',
  info: 'text-info',
  metric: 'text-brand-text',
};

// Committed color-by-region: one owned accent per tone.
const accentMap = {
  default: 'var(--color-border-strong)',
  success: 'var(--color-zone-a)',
  warning: 'var(--color-zone-c)',
  error: 'var(--color-danger)',
  info: 'var(--color-zone-b)',
  metric: 'var(--color-brand-primary)',
};

export const StatStrip = ({ items = [], className = '', compact = false }) => {
  if (!items.length) return null;

  return (
    <div
      className={`grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))] ${className}`}
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const color = item.color || 'default';
        const accent = accentMap[color] || accentMap.default;
        return (
          <div
            key={idx}
            title={item.title}
            className={`relative min-w-0 overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated/60 ${compact ? 'p-3.5' : 'p-4'}`}
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent }} />
            {Icon && (
              <Icon size={16} strokeWidth={2} className="absolute right-3.5 top-3.5 opacity-70" style={{ color: accent }} aria-hidden="true" />
            )}
            <div className="eyebrow pr-6 whitespace-normal">{item.label}</div>
            <div
              className={`financial-value mt-2 min-w-0 font-bold leading-none ${compact ? 'text-2xl' : 'text-[1.75rem]'} ${valueColorMap[color]} break-normal whitespace-pre-line ${item.valueClassName || ''}`}
            >
              {item.value}
            </div>
            {item.meta && (
              <div className="mt-2 text-xs leading-4 text-text-muted whitespace-normal">{item.meta}</div>
            )}
          </div>
        );
      })}
    </div>
  );
};

StatStrip.displayName = 'StatStrip';
