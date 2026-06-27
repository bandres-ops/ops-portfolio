import { memo } from 'react';

/**
 * ChartBase creates a responsive, pure SVG coordinate system container
 * using IdentifiKte's CSS variable design tokens. No external charting library needed.
 */
export const ChartBase = memo(({ 
  data = [], 
  width = 500, 
  height = 250, 
  className = '',
  type = 'bar' // 'bar' | 'line'
}) => {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-surface-overlay rounded-xl border border-border-default text-text-tertiary text-sm">
        No hay datos para mostrar
      </div>
    );
  }

  // Find max value for Y scaling
  const maxValue = Math.max(...data.map(d => d.value), 1);
  const chartHeight = height - 40; // reserve space for labels
  const chartWidth = width - 40;
  
  // SVG coordinates
  const paddingX = 40;
  const paddingY = 20;

  return (
    <div className={`relative w-full h-full min-h-[${height}px] bg-surface-base border border-border-default rounded-xl p-4 ${className}`}>
      <svg 
        viewBox={`0 0 ${width} ${height}`} 
        className="w-full h-full"
        preserveAspectRatio="none"
      >
        {/* Grid Lines */}
        <line x1={paddingX} y1={paddingY} x2={width} y2={paddingY} stroke="var(--color-border-subtle)" strokeWidth="1" strokeDasharray="4" />
        <line x1={paddingX} y1={height / 2} x2={width} y2={height / 2} stroke="var(--color-border-subtle)" strokeWidth="1" strokeDasharray="4" />
        <line x1={paddingX} y1={height - paddingY} x2={width} y2={height - paddingY} stroke="var(--color-border-default)" strokeWidth="1" />

        {/* Chart rendering */}
        {type === 'bar' && data.map((point, index) => {
          const barWidth = Math.max((chartWidth / data.length) - 10, 4);
          const barHeight = (point.value / maxValue) * chartHeight;
          const x = paddingX + (index * (chartWidth / data.length)) + 5;
          const y = height - paddingY - barHeight;

          return (
            <g key={index} className="transition-all duration-base ease-standard hover:opacity-80">
              <rect 
                x={x} 
                y={y} 
                width={barWidth} 
                height={barHeight} 
                fill={point.color || "var(--color-brand-primary)"} 
                rx="4"
              />
            </g>
          );
        })}

        {type === 'line' && (
          <path
            d={`M ${data.map((point, index) => {
              const x = paddingX + (index * (chartWidth / (data.length - 1 || 1)));
              const barHeight = (point.value / maxValue) * chartHeight;
              const y = height - paddingY - barHeight;
              return `${x},${y}`;
            }).join(' L ')}`}
            fill="none"
            stroke="var(--color-semantic-info)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
});

ChartBase.displayName = 'ChartBase';
