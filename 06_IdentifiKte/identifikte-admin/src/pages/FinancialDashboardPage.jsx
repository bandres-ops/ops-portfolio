import { derivePageCollectionRate } from '../components/reports/finance/financialSummaryMetrics.js';
import { useFinancialReportNavigation } from '../hooks/useFinancialReportNavigation.js';
import FinancialReportContent from '../components/reports/finance/FinancialReportContent.jsx';
import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import PageErrorBanner from '../components/PageErrorBanner';
import { TrendingUp } from 'lucide-react';
import { PageLoader } from '../components/ui/PageLoader';
import { EmptyState } from '../components/ui/EmptyState';

import { useFinancialReport } from '../hooks/useFinancialReport';
import FinancialExportButton from '../components/reports/FinancialExportButton';
import FinancialReportFilters from '../components/reports/FinancialReportFilters';

export default function FinancialDashboardPage() {
  const { eventId } = useParams();
  const {
    searchParams,
    setSearchParams,
    isEventView,
    attendanceFilters,
    availableReportTabs,
    activeReportTab,
    isOperationReport,
  } = useFinancialReportNavigation({ eventId });
  const { report, loading, error, exporting, handleExport, refresh } = useFinancialReport(eventId);

  const scopeTitle = isEventView ? 'Reportes del evento' : 'Reportes de la organización';
  const scopeSubtitle = isEventView
    ? 'Resumen operativo y financiero exclusivo de este evento'
    : 'Seguimiento financiero y comercial de tus eventos.';

  const activeEventCount = useMemo(
    () =>
      (report?.events || []).filter((event) => ['active', 'published'].includes(event.eventStatus)).length,
    [report]
  );
  const { collectionRate } = derivePageCollectionRate({ report });

  return (
    <div className="relative flex h-screen bg-background page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} className="z-10" />
      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] custom-scrollbar sm:p-6 sm:pt-6 md:p-8">
        <div className="w-full">
          {!isOperationReport && (
            <header className="mb-6 flex flex-col gap-5 border-b border-border-subtle pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                {!isEventView && <p className="text-sm font-medium text-brand-primary">Organización</p>}
                <h1 className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary sm:text-4xl">
                  {isEventView ? scopeTitle : 'Reportes'}
                </h1>
                <p className="mt-1.5 text-base text-text-secondary">{scopeSubtitle}</p>
              </div>
              {!isEventView && (
                <div className="self-end sm:self-auto">
                  <FinancialExportButton handleExport={handleExport} exporting={exporting} />
                </div>
              )}
            </header>
          )}

          {!isOperationReport && (
            <FinancialReportFilters
              tabs={availableReportTabs}
              activeTab={activeReportTab}
              onChange={(tab) => setSearchParams(tab === 'summary' ? {} : { tab })}
            />
          )}

          <PageErrorBanner message={error} onRetry={refresh} />

          {loading ? (
            <PageLoader text="Cargando dashboard financiero..." />
          ) : report ? (
            <FinancialReportContent
              activeReportTab={activeReportTab}
              isEventView={isEventView}
              eventId={eventId}
              report={report}
              setSearchParams={setSearchParams}
              attendanceFilters={attendanceFilters}
              searchParams={searchParams}
              activeEventCount={activeEventCount}
              collectionRate={collectionRate}
            />
          ) : (
            <EmptyState icon={TrendingUp} title="No hay datos" message="No se pudo cargar la información." />
          )}
        </div>
      </main>
    </div>
  );
}
