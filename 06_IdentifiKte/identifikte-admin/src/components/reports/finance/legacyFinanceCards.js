import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { Wallet } from 'lucide-react';
import { PlusCircle } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
export function buildLegacyFinanceCards({ report, collectionRate }) {
  const financeCards = [
    {
      label: 'Recaudación neta',
      value: formatCurrencyBreakdown(
        report.summary?.totalIncome,
        report.summary?.currency,
        report.summary?.totalsByCurrency,
        'totalIncome'
      ),
      icon: DollarSign,
    },
    {
      label: 'Cobros pendientes',
      value: formatCurrencyBreakdown(
        report.summary?.pendingCollection,
        report.summary?.currency,
        report.summary?.totalsByCurrency,
        'pendingCollection'
      ),
      icon: Wallet,
    },
    {
      label: 'Adicionales cobrados',
      value: formatCurrencyBreakdown(
        report.addons?.income,
        report.summary?.currency,
        report.addons?.incomeTotalsByCurrency,
        'amount'
      ),
      icon: PlusCircle,
    },
    {
      label: 'Cobranza',
      value: `${collectionRate.toLocaleString('es-AR')}%`,
      icon: TrendingUp,
    },
  ];
  return { financeCards };
}
