import { StatStrip } from '../../ui/StatStrip';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { PlusCircle } from 'lucide-react';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { Wallet } from 'lucide-react';
import { Ticket } from 'lucide-react';
import { ReceiptText } from 'lucide-react';
export default function LegacyEventFinancialMetrics({ report }) {
  return (
    <div className="hidden">
      <StatStrip
        items={[
          {
            label: 'Recaudación actual',
            value: formatMoney(report.summary.totalIncome, report.summary.currency),
            meta: report.summary.feePercent
              ? `Neto: ${formatMoney(
                  report.summary.totalIncome * (1 - report.summary.feePercent / 100),
                  report.summary.currency
                )}`
              : null,
            icon: DollarSign,
            color: 'success',
          },
          {
            label: 'Ingreso proyectado',
            value: formatMoney(
              (report.summary.projectedRevenue || 0) + (report.addons?.projected || 0),
              report.summary.currency
            ),
            meta: `Base + Adicionales`,
            icon: TrendingUp,
            color: 'metric',
          },
          {
            label: 'Ingresos por adicionales',
            value: formatMoney(report.addons?.income || 0, report.summary.currency),
            meta: `Proyectado: ${formatMoney(report.addons?.projected || 0, report.summary.currency)}`,
            icon: PlusCircle,
            color: 'info',
          },
        ]}
      />
      <StatStrip
        items={[
          {
            label: 'Pendientes de cobro',
            value: formatMoney(report.summary.pendingCollection, report.summary.currency),
            meta: `${formatCount(report.summary.ticketsPending)} inscripciones en espera`,
            icon: Wallet,
            color: 'warning',
          },
          {
            label: 'Inscripciones pagadas',
            value: formatCount(report.summary.ticketsSold),
            meta: 'Con comprobante de pago',
            icon: Ticket,
            color: 'success',
          },
          {
            label: 'Ticket Promedio',
            value: formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2),
            meta: 'Gasto promedio por persona',
            icon: ReceiptText,
            color: 'default',
          },
        ]}
      />
    </div>
  );
}
