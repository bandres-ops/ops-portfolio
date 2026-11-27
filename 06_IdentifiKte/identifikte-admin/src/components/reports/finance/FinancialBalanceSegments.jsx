export default function FinancialBalanceSegments({ points = [] }) {
  return (
    <g aria-label="Evolución del saldo neto">
      {points.slice(1).map((point, index) => {
        const previous = points[index];
        if (
          [previous?.x, previous?.y, point?.x, point?.y].some(
            (value) => value === null || value === undefined
          )
        )
          return null;

        const change = Number(point.payload?.Movimiento || 0);
        const color = change < 0 ? '#FF5A5F' : '#00E887';
        const controlDistance = Math.min(Math.abs(point.x - previous.x) * 0.42, 120);
        const path = `M ${previous.x},${previous.y} C ${previous.x + controlDistance},${previous.y} ${
          point.x - controlDistance
        },${point.y} ${point.x},${point.y}`;

        return (
          <g key={`${previous.x}-${point.x}`}>
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeOpacity={0.12}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </g>
  );
}
