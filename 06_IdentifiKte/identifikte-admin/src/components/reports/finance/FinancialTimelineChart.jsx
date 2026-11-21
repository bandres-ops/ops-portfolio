import { ResponsiveContainer } from 'recharts';
import { ComposedChart } from 'recharts';
import { CartesianGrid } from 'recharts';
import { XAxis } from 'recharts';
import { YAxis } from 'recharts';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { Tooltip } from 'recharts';
import { Area } from 'recharts';
import { Line } from 'recharts';
export default function FinancialTimelineChart({
  data,
  isDaily,
  currency,
  CustomTooltip,
  renderBalanceSegments,
  hasAddons,
}) {
  return (
    <div className="relative mt-3 h-[300px] w-full overflow-hidden rounded-xl border border-border-subtle bg-[#101715] px-2 pt-1 md:h-[340px] md:px-3">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 24, right: 25, left: 28, bottom: 20 }}>
          <defs>
            <linearGradient id="balance-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00E887" stopOpacity={0.26} />
              <stop offset="78%" stopColor="#00E887" stopOpacity={0.045} />
              <stop offset="100%" stopColor="#00E887" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#3A4A44" strokeOpacity={0.32} horizontal vertical />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#9BA7A1', fontSize: 10, fontWeight: 600 }}
            dy={15}
            minTickGap={isDaily ? 38 : 15}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#9BA7A1', fontSize: 10, fontWeight: 600 }}
            tickFormatter={(value) => formatMoney(value, currency, 0).replace(/\s/g, '')}
            dx={0}
            width={76}
            domain={[0, 'auto']}
            padding={{ top: 14, bottom: 14 }}
            scale="linear"
          />
          <Tooltip content={<CustomTooltip />} cursor={false} />
          <Area
            dataKey="Saldo neto"
            type="monotone"
            stroke="none"
            fill="url(#balance-area)"
            isAnimationActive={false}
            activeDot={false}
          />
          <Line
            dataKey="Saldo neto"
            stroke="transparent"
            strokeWidth={0}
            type="linear"
            activeDot={false}
            dot={false}
            name="Saldo neto"
            shape={renderBalanceSegments}
          />
          {hasAddons && (
            <Line
              dataKey="Adicionales"
              type="monotone"
              stroke="#5EA6FF"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              name="Adicionales"
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
