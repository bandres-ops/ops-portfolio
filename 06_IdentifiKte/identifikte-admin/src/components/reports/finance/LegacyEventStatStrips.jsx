import { StatStrip } from '../../ui/StatStrip';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { Ticket } from 'lucide-react';
import { ReceiptText } from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { Wallet } from 'lucide-react';
import { PlusCircle } from 'lucide-react';
export default function LegacyEventStatStrips({ report }) {
  return (
    <div className="mb-8 space-y-6">
      <section aria-labelledby="real-metrics-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="real-metrics-title"
              className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
            >
              REAL
            </h2>
            <p className="mt-1 text-xs text-text-muted">Movimientos confirmados en entradas pagadas.</p>
          </div>
        </div>
        <StatStrip
          compact
          items={[
            {
              label: 'Recaudación confirmada',
              value: formatMoney(report.summary.totalIncome, report.summary.currency),
              meta: 'Valor base de entradas pagadas',
              icon: DollarSign,
              color: 'success',
              title: 'Valor base después de descuentos/add-ons y antes de la comisión de IdentifiKTe.',
            },
            {
              label: 'Entradas pagadas',
              value: formatCount(report.summary.ticketsPaid ?? report.summary.ticketsSold),
              meta: 'Incluye ventas, manuales y cortesías',
              icon: Ticket,
              color: 'success',
            },
            {
              label: 'Ticket promedio cobrado',
              value: formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2),
              meta: 'Total cobrado al comprador por entrada',
              icon: ReceiptText,
              color: 'default',
            },
          ]}
        />
      </section>
      <section aria-labelledby="projection-metrics-title">
        <div className="mb-3">
          <h2
            id="projection-metrics-title"
            className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
          >
            PROYECCIÓN
          </h2>
          <p className="mt-1 text-xs text-text-muted">
            Estimaciones basadas en capacidad, precio configurado y adicionales.
          </p>
        </div>
        <StatStrip
          compact
          items={[
            {
              label: 'Proyección a capacidad',
              value: formatMoney(report.summary.projectedRevenue || 0, report.summary.currency),
              meta: 'Capacidad × precio base',
              icon: TrendingUp,
              color: 'metric',
            },
            {
              label: 'Pendientes de cobro',
              value: formatMoney(report.summary.pendingCollection, report.summary.currency),
              meta: `${formatCount(report.summary.ticketsPending)} entradas en espera`,
              icon: Wallet,
              color: 'warning',
            },
            {
              label: 'Adicionales proyectados',
              value: formatMoney(report.addons?.projected || 0, report.summary.currency),
              meta: `Cobrados: ${formatMoney(report.addons?.income || 0, report.summary.currency)}`,
              icon: PlusCircle,
              color: 'info',
            },
          ]}
        />
      </section>
    </div>
  );
}
