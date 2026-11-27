import { Wallet } from 'lucide-react';
import { formatCount } from '../../../utils/financialReportFormatting.js';
import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { CheckCircle2 } from 'lucide-react';
import { CalendarDays } from 'lucide-react';
import { RotateCcw } from 'lucide-react';
export function buildOrganizationNotices({
  hasPendingCollection,
  pendingEntries,
  pendingCollection,
  currency,
  report,
  activeEventCount,
  refundedEntries,
}) {
  const organizationNotices = [
    hasPendingCollection
      ? {
          icon: Wallet,
          tone: 'bg-warning/10 text-warning',
          title: 'Cobranza por resolver',
          detail: `${formatCount(pendingEntries)} entradas por ${formatCurrencyBreakdown(
            pendingCollection,
            currency,
            report?.summary?.totalsByCurrency,
            'pendingCollection'
          )} esperan cobro en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: 'bg-brand-primary/10 text-brand-primary',
          title: 'Cobranza consolidada al día',
          detail: 'No hay cobros pendientes entre los eventos seleccionados.',
        },
    activeEventCount > 0
      ? {
          icon: CalendarDays,
          tone: 'bg-info/10 text-info',
          title: `${formatCount(activeEventCount)} ${
            activeEventCount === 1 ? 'operación en curso' : 'operaciones en curso'
          }`,
          detail: 'Seguimiento centralizado de los eventos que están activos.',
        }
      : {
          icon: CalendarDays,
          tone: 'bg-text-muted/10 text-text-secondary',
          title: 'No hay operaciones activas',
          detail: 'Creá o activá un evento cuando estés listo para comenzar.',
        },
    refundedEntries > 0
      ? {
          icon: RotateCcw,
          tone: 'bg-danger/10 text-danger',
          title: 'Movimientos de reembolso',
          detail: `${formatCount(
            refundedEntries
          )} entradas fueron reembolsadas o canceladas en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: 'bg-brand-primary/10 text-brand-primary',
          title: 'Sin reembolsos recientes',
          detail: 'No hay cancelaciones ni reembolsos para revisar.',
        },
  ];
  return { organizationNotices };
}
