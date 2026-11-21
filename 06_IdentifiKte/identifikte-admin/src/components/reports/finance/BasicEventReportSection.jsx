import { MonthlyBars } from '../FinancialReportCharts.jsx';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { StatStrip } from '../../ui/StatStrip';
import { Ticket } from 'lucide-react';
import { ReceiptText } from 'lucide-react';
import { Wallet } from 'lucide-react';
export default function BasicEventReportSection({ tab, report, stats }) {
  if (tab === 'sales') {
    return (
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface p-6">
            <MonthlyBars
              items={report.monthly || []}
              dailyItems={report.daily || []}
              currency={report.summary?.currency}
              title="Evolución de ventas"
              subtitle="Ingresos cobrados y pendientes del evento."
            />
          </section>
          <section className="rounded-xl border border-border bg-surface p-6">
            <h2 className="mb-4 text-base font-semibold text-text-primary">Origen de entradas</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Transferencias</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.bankTransferTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Manual</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.manualTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Cortesías</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.complimentaryTickets)}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <StatStrip
        items={[
          {
            label: 'Entradas emitidas',
            value: stats?.paid ?? 0,
            meta: 'Ventas, manuales y cortesías válidas',
            icon: Ticket,
            color: 'default',
          },
          {
            label: 'Con check-in',
            value: stats?.checked_in ?? 0,
            meta: 'Check-in confirmado',
            icon: ReceiptText,
            color: 'info',
          },
          {
            label: 'Pendientes de ingreso',
            value: stats?.pending_checkin ?? 0,
            meta: 'Emitidas que aún no ingresaron',
            icon: Wallet,
            color: 'warning',
          },
        ]}
      />
      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold text-text-primary">Estado de asistencia</h2>
        <p className="mt-1 text-sm text-text-secondary">
          La información básica de ingreso permanece disponible para todos los planes.
        </p>
      </section>
    </section>
  );
}
