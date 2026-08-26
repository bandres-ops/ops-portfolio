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

export const StatStrip = ({ items = [], className = '' }) => {
  if (!items.length) return null;

  return (
    <div className={`bg-border-subtle border border-border rounded-xl overflow-hidden ${className}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-none xl:grid-flow-col xl:auto-cols-fr gap-[1px]">
        {items.map((item, idx) => {
          const Icon = item.icon;
          const color = item.color || 'default';
          return (
            <div
              key={idx}
              title={item.title}
              className="relative flex items-start gap-3 p-5 bg-surface"
            >
              {Icon && (
                <div className={`p-2 rounded-lg shrink-0 ${iconBgMap[color]}`}>
                  <Icon size={18} strokeWidth={2} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-text-muted uppercase tracking-wider mb-1 whitespace-normal leading-4">
                  {item.label}
                </div>
                <div className={`text-2xl font-bold tracking-tight leading-none ${colorMap[color]} break-words`}>
                  {item.value}
                </div>
                {item.meta && (
                  <div className="text-xs text-text-muted mt-1.5 whitespace-normal leading-4">{item.meta}</div>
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
