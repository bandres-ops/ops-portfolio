import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { Ticket } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { CalendarDays } from 'lucide-react';
import { platformFeeDetail } from './platformFeeDetail.js';
export function buildOrganizationMetricCards({
  report,
  currency,
  paidEntries,
  collectionRate,
  activeEventCount,
}) {
  const metrics = [
    {
      label: 'Recaudación neta',
      detail: platformFeeDetail(report?.summary, currency),
      value: formatCurrencyBreakdown(
        report?.summary?.totalIncome,
        currency,
        report?.summary?.totalsByCurrency,
        'totalIncome'
      ),
      icon: DollarSign,
    },
    {
      label: 'Entradas pagadas',
      value: formatCount(paidEntries),
      icon: Ticket,
    },
    {
      label: 'Cobranza',
      value: `${collectionRate.toLocaleString('es-AR')}%`,
      icon: TrendingUp,
    },
    {
      label: 'Eventos activos',
      value: formatCount(activeEventCount),
      icon: CalendarDays,
    },
  ];
  return { metrics };
}
