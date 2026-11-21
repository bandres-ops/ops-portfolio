import { useState } from 'react';
import { ChevronDown, TrendingUp } from 'lucide-react';
import {
  ComposedChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { formatMoney, formatMonthLabel, formatCount } from '../../utils/financialReportFormatting.js';

function MetricBars({
  items,
  labelKey,
  valueKey,
  noteKey,
  noteFormatter,
  colorClass = 'bg-brand-primary',
  emptyLabel = 'Sin datos',
  currency = 'ARS',
}) {
  const categoryCurrencies = new Set(
    items.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency))
  );
  const hasMixedCurrencyItems =
    categoryCurrencies.size > 1 ||
    items.some((item) => item.mixedCurrencies || (item.totalsByCurrency || []).length > 1);
  if (hasMixedCurrencyItems) {
    return (
      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={String(item[labelKey])}
            className="rounded-lg border border-border-subtle bg-background/50 p-3"
          >
            <p className="text-sm font-semibold text-text-primary">{item[labelKey]}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {(item.totalsByCurrency || []).map((bucket) => (
                <span key={bucket.currency} className="text-xs text-text-secondary">
                  {bucket.currency}: {formatMoney(bucket[valueKey], bucket.currency)}
                  {noteKey && bucket[noteKey] != null
                    ? ` · Promedio ${formatMoney(bucket[noteKey], bucket.currency, 2)}`
                    : ''}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  const maxValue = Math.max(...items.map((item) => Number(item[valueKey] || 0)), 1);

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border rounded-xl bg-background text-text-secondary text-sm">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {items.map((item) => {
        const value = Number(item[valueKey] || 0);
        const width = Math.max((value / maxValue) * 100, value > 0 ? 4 : 0);

        return (
          <div
            key={String(item[labelKey])}
            className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 md:gap-4 items-center"
          >
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-text-primary truncate" title={item[labelKey]}>
                {item[labelKey]}
              </span>
              {noteKey && (
                <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider truncate mt-0.5">
                  {noteFormatter ? noteFormatter(item[noteKey], item) : item[noteKey]}
                </span>
              )}
            </div>
            <div className="h-1.5 bg-input-background rounded-full overflow-hidden w-full hidden md:block">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${colorClass}`}
                style={{ width: `${width}%` }}
              />
            </div>
            <div className="text-[15px] font-bold text-text-primary whitespace-nowrap md:text-right">
              {formatMoney(value, currency)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function MonthlyBars({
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
      <div className="space-y-6">
        {chartCurrencies.map((chartCurrency) => {
          let running = 0;
          const currencyData = sourceItems.map((item) => {
            const bucket = (item.totalsByCurrency || []).find((value) => value.currency === chartCurrency);
            if (bucket && item === sourceItems[0]) running = Number(bucket.openingBalance || 0);
            running += Number(bucket?.netMovement ?? bucket?.income ?? 0);
            const dateValue = isDaily ? item.day : item.month;
            return {
              label: item.label || formatMonthLabel(dateValue),
              balance: running,
              movement: Number(bucket?.netMovement ?? bucket?.income ?? 0),
              refunds: Number(bucket?.refundedAmount || 0),
            };
          });
          const visible =
            period === 'all' ? currencyData : currencyData.slice(-Number(period) * (isDaily ? 31 : 1));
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
  const hasLedgerMovements = sourceItems.some((item) => Number(item.ledgerEntryCount || 0) > 0);
  let runningBalance = Number(sourceItems[0]?.openingBalance || 0);
  let runningAddons = 0;
  const cumulativeItems = sourceItems.map((item) => {
    const movement = hasLedgerMovements ? Number(item.netMovement || 0) : Number(item.income || 0);
    runningBalance += movement;
    runningAddons += Number(item.addonsIncome || 0);
    return { ...item, runningBalance, runningAddons };
  });

  let filteredItems = cumulativeItems;
  if (period !== 'all') {
    const periodCount = Number(period);
    filteredItems = cumulativeItems.slice(-(isDaily ? periodCount * 31 : periodCount));
  }

  const data = filteredItems.map((item) => {
    const movement = hasLedgerMovements ? Number(item.netMovement || 0) : Number(item.income || 0);
    const dateValue = isDaily ? item.day : item.month;
    const d = new Date(dateValue);
    let name = item.label || formatMonthLabel(dateValue);
    if (!Number.isNaN(d.getTime())) {
      name = new Intl.DateTimeFormat(
        'es-AR',
        isDaily ? { day: '2-digit', month: 'short' } : { month: 'short', year: '2-digit' }
      )
        .format(d)
        .replace('.', '');
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }
    return {
      name,
      'Saldo neto': Number(item.runningBalance || 0),
      Movimiento: movement,
      Reembolsado: Number(item.refundedAmount || 0),
      Adicionales: Number(item.runningAddons || 0),
    };
  });

  const allZero = data.every((d) => d['Saldo neto'] === 0 && d.Movimiento === 0);
  const hasAddons = Number(addonsTotal || 0) > 0 || data.some((item) => item.Adicionales > 0);

  if (allZero && data.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-background text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-muted" />
        <p className="font-semibold text-text-primary">Sin ingresos registrados</p>
        <p className="text-xs text-text-muted mt-1">Aún no hay movimientos en este período.</p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const saldoNeto = payload.find((p) => p.dataKey === 'Saldo neto')?.value || 0;
      const adicionales = payload.find((p) => p.dataKey === 'Adicionales')?.value || 0;
      const movement = payload[0]?.payload?.Movimiento || 0;
      const reembolsado = payload[0]?.payload?.Reembolsado || 0;

      return (
        <div className="bg-input-background p-4 border border-[#3A4043] rounded-xl shadow-2xl min-w-[200px]">
          <p className="font-bold text-text-primary mb-3 capitalize text-[13px] border-b border-border pb-2">
            {label}
          </p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#C4F6DE' }} />
                <span className="text-xs font-medium text-text-secondary">Saldo acumulado</span>
              </div>
              <span className="text-[13px] font-bold text-white">{formatMoney(saldoNeto, currency)}</span>
            </div>
            {adicionales > 0 && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-border-subtle mt-1">
                <div className="flex items-center gap-2">
                  <div className="h-px w-3 bg-[#5EA6FF]" />
                  <span className="text-xs font-medium text-text-secondary">Adicionales acumulados</span>
                </div>
                <span className="text-[13px] font-bold text-[#8DBDFF]">
                  {formatMoney(adicionales, currency)}
                </span>
              </div>
            )}
            {movement !== 0 && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-border-subtle mt-1">
                <span className={`text-xs font-bold ${movement > 0 ? 'text-brand-primary' : 'text-red-400'}`}>
                  {movement > 0 ? 'Subió en el período' : 'Bajó en el período'}
                </span>
                <span
                  className={`text-[13px] font-bold ${movement > 0 ? 'text-brand-primary' : 'text-red-400'}`}
                >
                  {movement > 0 ? '+' : '−'}
                  {formatMoney(Math.abs(movement), currency)}
                </span>
              </div>
            )}
            {reembolsado > 0 && (
              <p className="text-[11px] font-medium text-red-400">
                Incluye {formatMoney(reembolsado, currency)} reembolsados
              </p>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  const renderLegend = () => (
    <div className="flex items-center justify-end gap-5 text-[11px] font-semibold text-text-secondary mb-2 md:mb-0">
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#00E887' }} />
        <span>Sube</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full bg-[#FF5A5F]" />
        <span>Baja / reembolso</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#C4F6DE' }} />
        <span>Saldo acumulado</span>
      </div>
      {hasAddons && (
        <div className="flex items-center gap-2">
          <div className="h-px w-3 bg-[#5EA6FF]" />
          <span>Adicionales</span>
        </div>
      )}
    </div>
  );

  const renderBalanceSegments = ({ points = [] }) => (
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

  return (
    <div className="flex flex-col w-full h-full">
      {/* ── Header Compartido ── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-text-primary">{title}</h2>
          <p className="text-xs text-text-secondary mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-col md:items-end gap-3 shrink-0">
          {!hideControls && (
            <label className="relative block">
              <span className="sr-only">Vista y período del gráfico</span>
              <select
                value={chartRange}
                onChange={(event) => setChartRange(event.target.value)}
                className="report-select min-h-11 appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-10 text-sm font-medium text-text-primary outline-none transition-colors hover:border-border-strong focus:border-brand-primary"
              >
                <option value="monthly-6">Mensual · últimos 6 meses</option>
                <option value="monthly-12">Mensual · últimos 12 meses</option>
                <option value="monthly-all">Mensual · histórico</option>
                {dailyItems.length > 0 && (
                  <>
                    <option value="daily-1">Diario · últimos 30 días</option>
                    <option value="daily-3">Diario · últimos 90 días</option>
                    <option value="daily-all">Diario · histórico</option>
                  </>
                )}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary"
                aria-hidden="true"
              />
            </label>
          )}
          <div className="hidden md:block">{renderLegend()}</div>
        </div>
      </div>
      <div className="md:hidden">{renderLegend()}</div>

      {/* ── Gráfico ── */}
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
    </div>
  );
}
function OrganizationSalesTrend({ items, currency = 'ARS' }) {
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
function CollectionRateRing({ rate }) {
  const safeRate = Math.max(0, Math.min(Number(rate || 0), 100));
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const completed = (safeRate / 100) * circumference;
  return (
    <svg viewBox="0 0 48 48" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        className="text-input-background"
      />
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={String(completed) + ' ' + String(circumference - completed)}
        className="text-brand-primary"
      />
    </svg>
  );
}
export { MetricBars, MonthlyBars, OrganizationSalesTrend, CollectionRateRing };
