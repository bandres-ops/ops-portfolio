import { useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import PageErrorBanner from '../components/PageErrorBanner';
import { TrendingUp } from 'lucide-react';
import { PageLoader } from '../components/ui/PageLoader';
import { EmptyState } from '../components/ui/EmptyState';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { AnalyticsContent } from './AdvancedAnalyticsPage';
import OperationalAnalyticsContent from '../components/reports/OperationalAnalyticsContent';
import OrganizationAnalyticsSection from '../components/reports/OrganizationAnalyticsSection';
import PostEventReportSection from '../components/reports/PostEventReportSection';
import { reportTabs, organizationReportTabs } from '../components/reports/financialReportOptions.js';
import {
  OrganizationFinanceReport,
  OrganizationPostEventReportSection,
} from '../components/reports/OrganizationFinancialSummary.jsx';
import { formatMoney } from '../utils/financialReportFormatting.js';
import { useFinancialReport } from '../hooks/useFinancialReport';
import FinancialExportButton from '../components/reports/FinancialExportButton';
import FinancialReportFilters from '../components/reports/FinancialReportFilters';
import EventFinancialSummary from '../components/reports/EventFinancialSummary';
import OrganizationFinancialSummary from '../components/reports/OrganizationFinancialSummary';
export default function FinancialDashboardPage() {
  const { eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEventView = Boolean(eventId);
  const requestedReportTab = searchParams.get('tab');
  const attendanceFilters = {
    eventId: searchParams.get('event') || '',
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
  };
  const availableReportTabs = isEventView ? reportTabs : organizationReportTabs;
  const activeReportTab = availableReportTabs.some((tab) => tab.id === requestedReportTab)
    ? requestedReportTab
    : 'summary';
  const isOperationReport = isEventView && activeReportTab === 'operations';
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
  const totalCollectionBase =
    Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0) +
    Number(report?.summary?.ticketsPending || 0) +
    Number(report?.summary?.ticketsRefunded || 0);
  const collectionRate =
    totalCollectionBase > 0
      ? Math.round(
          (Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0) / totalCollectionBase) *
            1000
        ) / 10
      : 0;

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
            activeReportTab !== 'summary' ? (
              <div className="space-y-6">
                {isEventView && activeReportTab === 'post-event' ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.ADVANCED_ANALYTICS}
                    title="Informe post-evento"
                    description="Generá un reporte histórico y branded con los resultados consolidados del evento."
                    inline
                  >
                    <PostEventReportSection eventId={eventId} />
                  </FeatureGate>
                ) : null}
                {activeReportTab === 'sales' && (
                  <OrganizationFinanceReport report={report} eventView={isEventView} eventId={eventId} />
                )}
                {!isEventView && activeReportTab === 'post-event' && (
                  <OrganizationPostEventReportSection report={report} />
                )}
                {activeReportTab === 'sales' ? null : isEventView && activeReportTab === 'operations' ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.OPERATIONAL_ANALYTICS}
                    title="Analítica operacional"
                    description="Entendé disponibilidad, cumplimiento y respuesta operativa con datos reales de tu evento."
                    inline
                  >
                    <OperationalAnalyticsContent
                      eventId={eventId}
                      onReportTabChange={(tab) => setSearchParams(tab === 'summary' ? {} : { tab })}
                    />
                  </FeatureGate>
                ) : isEventView && activeReportTab === 'checkin' ? (
                  <OrganizationAnalyticsSection
                    tab="checkin"
                    report={report}
                    filters={attendanceFilters}
                    fixedEventId={eventId}
                    fixedEventName={report?.events?.[0]?.eventName}
                    onFilterChange={(changes) => {
                      const next = new URLSearchParams(searchParams);
                      next.set('tab', 'checkin');
                      ['from', 'to'].forEach((key) => {
                        const value = changes[key] !== undefined ? changes[key] : attendanceFilters[key];
                        if (value) next.set(key, value);
                        else next.delete(key);
                      });
                      setSearchParams(next);
                    }}
                  />
                ) : isEventView && !['sales', 'checkin', 'post-event'].includes(activeReportTab) ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.ADVANCED_ANALYTICS}
                    title="Analytics avanzados"
                    description="Compará ventas, asistencia y operación con datos reales de tu evento."
                    inline
                  >
                    <AnalyticsContent eventId={eventId} section={activeReportTab} />
                  </FeatureGate>
                ) : !isEventView && ['sales', 'post-event'].includes(activeReportTab) ? null : (
                  <OrganizationAnalyticsSection
                    tab={activeReportTab}
                    report={report}
                    filters={attendanceFilters}
                    selectedEventIds={(searchParams.get('compare') || '').split(',').filter(Boolean)}
                    onFilterChange={(changes) => {
                      const next = new URLSearchParams(searchParams);
                      next.set('tab', 'checkin');
                      ['eventId', 'from', 'to'].forEach((key) => {
                        const queryKey = key === 'eventId' ? 'event' : key;
                        const value = changes[key] !== undefined ? changes[key] : attendanceFilters[key];
                        if (value) next.set(queryKey, value);
                        else next.delete(queryKey);
                      });
                      setSearchParams(next);
                    }}
                  />
                )}
              </div>
            ) : !isEventView ? (
              <OrganizationFinancialSummary
                report={report}
                activeEventCount={activeEventCount}
                collectionRate={collectionRate}
                formatMoney={formatMoney}
                onCompare={(eventIds) => {
                  const next = new URLSearchParams(searchParams);
                  next.set('tab', 'comparison');
                  next.set('compare', eventIds.join(','));
                  setSearchParams(next);
                }}
              />
            ) : (
              <EventFinancialSummary report={report} collectionRate={collectionRate} />
            )
          ) : (
            <EmptyState icon={TrendingUp} title="No hay datos" message="No se pudo cargar la información." />
          )}
        </div>
      </main>
    </div>
  );
}
