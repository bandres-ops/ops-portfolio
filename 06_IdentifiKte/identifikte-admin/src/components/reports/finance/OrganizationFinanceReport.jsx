import FinanceMetricCards from './FinanceMetricCards.jsx';
import FinanceEvolutionPanels from './FinanceEvolutionPanels.jsx';
import FinanceMovementPanels from './FinanceMovementPanels.jsx';
import { deriveRevenueProgress } from './financialSummaryMetrics.js';
import { derivePaymentSources } from './financialSummaryMetrics.js';
import { deriveCollectionMetrics } from './financialSummaryMetrics.js';
import { useState } from 'react';
import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { Wallet } from 'lucide-react';
import { PlusCircle } from 'lucide-react';
import { ReceiptText } from 'lucide-react';
import OnlinePaymentReconciliation from './OnlinePaymentReconciliation.jsx';
import { FinancialPeriodFilters } from '../FinancialReportFilters';
import { platformFeeDetail } from './platformFeeDetail.js';

export default function OrganizationFinanceReport({ report, eventView = false, eventId }) {
  const [chartRange, setChartRange] = useState('monthly-12');
  const [selectedEventId, setSelectedEventId] = useState('');
  const { summary, currency, collectionBase, collectionRate } = deriveCollectionMetrics({ report });
  const { totalSources, sources } = derivePaymentSources({ summary });
  const { projected, actual, projectionRate } = deriveRevenueProgress({ summary });
  const onlineSummaryEventId = eventView ? eventId || report?.events?.[0]?.eventId : selectedEventId;
  const sourceLabel = {
    bank_transfer: 'Transferencia',
    transfer: 'Transferencia',
    transferencia: 'Transferencia',
    provider: 'Mercado Pago',
    mercado_pago: 'Mercado Pago',
    mercadopago: 'Mercado Pago',
    manual: 'Manual',
    complimentary: 'Cortesía',
    courtesy: 'Cortesía',
    unknown: 'Sin determinar',
  };
  const financeCards = [
    {
      label: 'Recaudación neta',
      detail: platformFeeDetail(summary, currency),
      value: formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, 'totalIncome'),
      icon: DollarSign,
    },
    {
      label: 'Cobros pendientes',
      value: formatCurrencyBreakdown(
        summary.pendingCollection,
        currency,
        summary.totalsByCurrency,
        'pendingCollection'
      ),
      icon: Wallet,
    },
    {
      label: 'Adicionales cobrados',
      value: formatCurrencyBreakdown(
        report?.addons?.income,
        currency,
        report?.addons?.incomeTotalsByCurrency,
        'amount'
      ),
      icon: PlusCircle,
    },
    {
      label: 'Ticket promedio',
      value: formatCurrencyBreakdown(
        summary.averagePerRegistration,
        currency,
        summary.totalsByCurrency,
        'averagePerRegistration'
      ),
      icon: ReceiptText,
    },
  ];

  return (
    <div className="space-y-5">
      <OnlinePaymentReconciliation eventId={onlineSummaryEventId} />
      <FinancialPeriodFilters
        report={report}
        eventView={eventView}
        chartRange={chartRange}
        setChartRange={setChartRange}
        selectedEventId={selectedEventId}
        setSelectedEventId={setSelectedEventId}
      />
      <FinanceMetricCards financeCards={financeCards} />
      <FinanceEvolutionPanels
        report={report}
        currency={currency}
        chartRange={chartRange}
        setChartRange={setChartRange}
        eventView={eventView}
        sources={sources}
        totalSources={totalSources}
        collectionRate={collectionRate}
        collectionBase={collectionBase}
      />
      <FinanceMovementPanels
        report={report}
        currency={currency}
        sourceLabel={sourceLabel}
        actual={actual}
        summary={summary}
        projected={projected}
        projectionRate={projectionRate}
      />
    </div>
  );
}
