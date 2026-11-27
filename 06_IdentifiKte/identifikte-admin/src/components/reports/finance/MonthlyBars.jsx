import FinancialTimelineChart from './FinancialTimelineChart.jsx';
import FinancialChartHeader from './FinancialChartHeader.jsx';
import FinancialBalanceSegments from './FinancialBalanceSegments.jsx';
import FinancialChartLegend from './FinancialChartLegend.jsx';
import FinancialChartTooltip from './FinancialChartTooltip.jsx';
import { buildFinancialTimelineSeries } from './financialTimelineSeries.js';
import MultiCurrencyFinancialChart from './MultiCurrencyFinancialChart.jsx';
import { useState } from 'react';
import { TrendingUp } from 'lucide-react';

export default function MonthlyBars({
  items,
  dailyItems = [],
  addonsTotal = 0,
  currency = 'ARS',
  title = 'Evolución del saldo neto',
  subtitle = 'Cobros acumulados —incluidos los manuales con importe— menos reembolsos, a lo largo del tiempo.',
  chartRange: controlledChartRange,
  onChartRangeChange,
  hideControls = false,
}) {
  const [internalChartRange, setInternalChartRange] = useState('monthly-12');
  const chartRange = controlledChartRange || internalChartRange;
  const setChartRange = onChartRangeChange || setInternalChartRange;
  const [granularity, period] = chartRange.split('-');

  if ((!items || items.length === 0) && (!dailyItems || dailyItems.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-background text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-muted" />
        <p className="font-semibold text-text-primary">Todavía no hay datos suficientes</p>
        <p className="text-xs text-text-muted mt-1">Los ingresos aparecerán cuando existan movimientos.</p>
      </div>
    );
  }

  const isDaily = granularity === 'daily' && dailyItems.length > 0;
  const sourceItems = isDaily ? dailyItems : items || [];
  const chartCurrencies = [
    ...new Set(sourceItems.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency))),
  ].sort();
  if (chartCurrencies.length > 1) {
    return (
      <MultiCurrencyFinancialChart
        chartCurrencies={chartCurrencies}
        sourceItems={sourceItems}
        isDaily={isDaily}
        period={period}
      />
    );
  }
  const { data, allZero, hasAddons } = buildFinancialTimelineSeries({
    sourceItems,
    period,
    isDaily,
    addonsTotal,
  });

  if (allZero && data.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-background text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-muted" />
        <p className="font-semibold text-text-primary">Sin ingresos registrados</p>
        <p className="text-xs text-text-muted mt-1">Aún no hay movimientos en este período.</p>
      </div>
    );
  }

  const CustomTooltip = (props) => <FinancialChartTooltip {...props} currency={currency} />;

  const renderLegend = (props) => <FinancialChartLegend {...props} hasAddons={hasAddons} />;

  const renderBalanceSegments = (props) => <FinancialBalanceSegments {...props} />;

  return (
    <div className="flex flex-col w-full h-full">
      {/* ── Header Compartido ── */}
      <FinancialChartHeader
        title={title}
        subtitle={subtitle}
        hideControls={hideControls}
        chartRange={chartRange}
        setChartRange={setChartRange}
        dailyItems={dailyItems}
        renderLegend={renderLegend}
      />
      <div className="md:hidden">{renderLegend()}</div>

      {/* ── Gráfico ── */}
      <FinancialTimelineChart
        data={data}
        isDaily={isDaily}
        currency={currency}
        CustomTooltip={CustomTooltip}
        renderBalanceSegments={renderBalanceSegments}
        hasAddons={hasAddons}
      />
    </div>
  );
}
