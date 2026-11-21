import { buildCurrencyTimelineSeries } from './financialCurrencySeries.js';

import { ResponsiveContainer } from 'recharts';
import { ComposedChart } from 'recharts';
import { CartesianGrid } from 'recharts';
import { XAxis } from 'recharts';
import { YAxis } from 'recharts';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { Tooltip } from 'recharts';
import { Area } from 'recharts';
import { Bar } from 'recharts';
import { Line } from 'recharts';
export default function MultiCurrencyFinancialChart({ chartCurrencies, sourceItems, isDaily, period }) {
  return (
    <div className="space-y-6">
      {chartCurrencies.map((chartCurrency) => {
        const { visible } = buildCurrencyTimelineSeries({ sourceItems, chartCurrency, isDaily, period });
        return (
          <section key={chartCurrency}>
            <h3 className="mb-2 text-sm font-semibold text-text-secondary">{chartCurrency}</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={visible}>
                  <CartesianGrid stroke="#3A4A44" strokeOpacity={0.32} />
                  <XAxis dataKey="label" tick={{ fill: '#9BA7A1', fontSize: 10 }} />
                  <YAxis
                    tickFormatter={(value) => formatMoney(value, chartCurrency, 0).replace(/\s/g, '')}
                    tick={{ fill: '#9BA7A1', fontSize: 10 }}
                  />
                  <Tooltip formatter={(value, name) => [formatMoney(value, chartCurrency), name]} />
                  <Area dataKey="balance" name="Saldo acumulado" fill="#00E88722" stroke="#00E887" />
                  <Bar dataKey="movement" name="Movimiento" fill="#6B8CFF" />
                  <Line dataKey="refunds" name="Reembolsos" stroke="#FF5A5F" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>
        );
      })}
    </div>
  );
}
