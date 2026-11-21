import { deriveFinancialTooltipMetrics } from './financialSummaryMetrics.js';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
export default function FinancialChartTooltip({ active, payload, label, currency }) {
  if (active && payload && payload.length) {
    const { saldoNeto, adicionales, movement, reembolsado } = deriveFinancialTooltipMetrics(payload);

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
}
