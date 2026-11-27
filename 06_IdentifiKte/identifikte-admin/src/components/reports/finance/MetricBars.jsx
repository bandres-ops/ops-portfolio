import { formatMoney } from '../../../utils/financialReportFormatting.js';
export default function MetricBars({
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
