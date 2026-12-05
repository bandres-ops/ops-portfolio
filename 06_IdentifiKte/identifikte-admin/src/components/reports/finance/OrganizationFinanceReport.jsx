import FinanceMetricCards from './FinanceMetricCards.jsx';
import FinanceEvolutionPanels from './FinanceEvolutionPanels.jsx';
import FinanceMovementPanels from './FinanceMovementPanels.jsx';
import { deriveRevenueProgress } from './financialSummaryMetrics.js';
import { derivePaymentSources } from './financialSummaryMetrics.js';
import { deriveCollectionMetrics } from './financialSummaryMetrics.js';
import { useState, useEffect } from 'react';
import api from '../../../services/api';
import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
import { DollarSign } from 'lucide-react';
import { Wallet } from 'lucide-react';
import { PlusCircle } from 'lucide-react';
import { ReceiptText } from 'lucide-react';
import { FinancialPeriodFilters } from '../FinancialReportFilters';
import { platformFeeDetail } from './platformFeeDetail.js';

export default function OrganizationFinanceReport({ report, eventView = false }) {
  const [chartRange, setChartRange] = useState('monthly-12');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [scopedReport, setScopedReport] = useState(null);
  const [scopedLoading, setScopedLoading] = useState(false);

  useEffect(() => {
    if (eventView || !selectedEventId) { setScopedReport(null); return undefined; }
    let cancelled = false;
    setScopedLoading(true);
    api.get(`/api/events/${selectedEventId}/finance-dashboard`)
      .then((response) => { if (!cancelled) setScopedReport(response.data?.data || null); })
      .catch(() => { if (!cancelled) setScopedReport(null); })
      .finally(() => { if (!cancelled) setScopedLoading(false); });
    return () => { cancelled = true; };
  }, [eventView, selectedEventId]);

  const activeReport = !eventView && selectedEventId ? (scopedReport || report) : report;
  const { summary, currency, collectionBase, collectionRate } = deriveCollectionMetrics({ report: activeReport });
  const { totalSources, sources } = derivePaymentSources({ summary });
  const { projected, actual, projectionRate } = deriveRevenueProgress({ summary });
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
        activeReport?.addons?.income,
        currency,
        activeReport?.addons?.incomeTotalsByCurrency,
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
      <FinancialPeriodFilters
        report={report}
        eventView={eventView}
        chartRange={chartRange}
        setChartRange={setChartRange}
        selectedEventId={selectedEventId}
        setSelectedEventId={setSelectedEventId}
      />
      <div className={`space-y-5 ${scopedLoading ? 'opacity-60 transition-opacity' : ''}`} aria-busy={scopedLoading}>
      <FinanceMetricCards financeCards={financeCards} />
      <FinanceEvolutionPanels
        report={activeReport}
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
        report={activeReport}
        currency={currency}
        sourceLabel={sourceLabel}
        actual={actual}
        summary={summary}
        projected={projected}
        projectionRate={projectionRate}
      />
      </div>
    </div>
  );
}
