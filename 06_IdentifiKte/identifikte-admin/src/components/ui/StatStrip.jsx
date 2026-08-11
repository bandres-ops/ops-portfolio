import React from 'react';

/**
 * StatStrip — Franja de métricas horizontal sin tarjetas individuales.
 * Reemplaza las múltiples StatCard por un bloque integrado con separadores.
 *
 * @param {Array} items - [{ label, value, icon?, color?, meta? }]
 *   color: 'default' | 'success' | 'warning' | 'error' | 'info' | 'metric'
 */
const colorMap = {
  default: 'text-text-primary',
  success: 'text-semantic-success',
  warning: 'text-semantic-warning',
  error: 'text-semantic-error',
  info: 'text-semantic-info',
  metric: 'text-semantic-metric',
};

const iconBgMap = {
  default: 'bg-surface-input text-text-secondary',
  success: 'bg-semantic-success/10 text-semantic-success',
  warning: 'bg-semantic-warning/10 text-semantic-warning',
  error: 'bg-semantic-error/10 text-semantic-error',
  info: 'bg-semantic-info/10 text-semantic-info',
  metric: 'bg-semantic-metric/10 text-semantic-metric',
};

export const StatStrip = ({ items = [], className = '' }) => {
  if (!items.length) return null;

  return (
    <div className={`bg-surface-overlay border border-border-default rounded-xl overflow-hidden ${className}`}>
      <div className="grid grid-cols-2 lg:grid-cols-none" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item, idx) => {
          const Icon = item.icon;
          const color = item.color || 'default';
          return (
            <div
              key={idx}
              className={`relative flex items-start gap-3 p-5 ${
                idx > 0 ? 'border-l border-border-subtle max-lg:border-l-0 max-lg:odd:border-l-0 max-lg:nth-child-n-plus-3:border-t max-lg:[&:nth-child(n+3)]:border-t' : ''
              } ${idx >= 2 ? 'max-lg:border-t max-lg:border-border-subtle' : ''}`}
              style={idx > 0 ? {} : {}}
            >
              {Icon && (
                <div className={`p-2 rounded-lg shrink-0 ${iconBgMap[color]}`}>
                  <Icon size={18} strokeWidth={2} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-text-tertiary uppercase tracking-wider mb-1 truncate">
                  {item.label}
                </div>
                <div className={`text-2xl font-bold tracking-tight leading-none ${colorMap[color]}`}>
                  {item.value}
                </div>
                {item.meta && (
                  <div className="text-xs text-text-tertiary mt-1.5 truncate">{item.meta}</div>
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
