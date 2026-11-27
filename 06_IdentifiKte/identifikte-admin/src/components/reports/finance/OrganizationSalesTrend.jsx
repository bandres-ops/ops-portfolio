import { formatMonthLabel } from '../../../utils/financialReportFormatting.js';
import { ResponsiveContainer } from 'recharts';
import { ComposedChart } from 'recharts';
import { CartesianGrid } from 'recharts';
import { XAxis } from 'recharts';
import { YAxis } from 'recharts';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { Tooltip } from 'recharts';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { Legend } from 'recharts';
import { Bar } from 'recharts';
import { Line } from 'recharts';
export default function OrganizationSalesTrend({ items, currency = 'ARS' }) {
  if (!items?.length)
    return (
      <div className="flex min-h-48 items-center justify-center text-sm text-text-muted">
        Todavía no hay movimientos registrados.
      </div>
    );
  const currencies = [
    ...new Set(items.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency))),
  ].sort();
  const series = currencies.length ? currencies : currency ? [currency] : [];
  return (
    <div className="space-y-5">
      {series.map((seriesCurrency) => {
        const data = items.map((item) => ({
          name: item.label || formatMonthLabel(item.month),
          ventas: Number(item.ticketsSold || 0),
          ingresos: Number(
            (item.totalsByCurrency || []).find((bucket) => bucket.currency === seriesCurrency)?.income ??
              (currencies.length ? 0 : item.income) ??
              0
          ),
        }));
        return (
          <section key={seriesCurrency} className="h-64 w-full">
            <h3 className="mb-1 text-xs font-semibold text-text-secondary">Ingresos · {seriesCurrency}</h3>
            <ResponsiveContainer width="100%" height="90%">
              <ComposedChart data={data} margin={{ top: 12, right: 18, left: 0, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="#25292B" strokeOpacity={0.5} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#929A9D', fontSize: 10 }}
                  dy={8}
                />
                <YAxis
                  yAxisId="sales"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#929A9D', fontSize: 10 }}
                  width={36}
                />
                <YAxis
                  yAxisId="income"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#929A9D', fontSize: 10 }}
                  width={56}
                  tickFormatter={(value) => formatMoney(value, seriesCurrency, 0).replace(/\s/g, '')}
                />
                <Tooltip
                  contentStyle={{
                    background: '#171B1D',
                    border: '1px solid #303638',
                    borderRadius: 8,
                    color: '#F4F6F5',
                  }}
                  labelClassName="text-text-primary"
                  formatter={(value, name) => [
                    name === 'Ingresos' ? formatMoney(value, seriesCurrency) : formatCount(value),
                    name === 'Ventas' ? 'Entradas' : name,
                  ]}
                />
                <Legend
                  wrapperStyle={{ color: '#A7AFAC', fontSize: 11, paddingTop: 8 }}
                  formatter={(value) => (value === 'Ventas' ? 'Entradas' : value)}
                />
                <Bar
                  yAxisId="sales"
                  dataKey="ventas"
                  name="Ventas"
                  fill="#6B8CFF"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                />
                <Line
                  yAxisId="income"
                  type="monotone"
                  dataKey="ingresos"
                  name="Ingresos"
                  stroke="#00E887"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </section>
        );
      })}
    </div>
  );
}
