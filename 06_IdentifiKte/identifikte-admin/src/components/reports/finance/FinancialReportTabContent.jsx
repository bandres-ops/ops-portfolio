import FinancialAnalyticsContent from './FinancialAnalyticsContent.jsx';
import { FeatureGate } from '../../entitlements/FeatureGate';
import { FEATURE_CODES } from '../../../services/featureEntitlementService';
import PostEventReportSection from '../PostEventReportSection';
import { OrganizationFinanceReport } from '../OrganizationFinancialSummary.jsx';
import { OrganizationPostEventReportSection } from '../OrganizationFinancialSummary.jsx';

export default function FinancialReportTabContent({
  isEventView,
  activeReportTab,
  eventId,
  report,
  setSearchParams,
  attendanceFilters,
  searchParams,
}) {
  return (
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
      <FinancialAnalyticsContent
        activeReportTab={activeReportTab}
        isEventView={isEventView}
        eventId={eventId}
        setSearchParams={setSearchParams}
        report={report}
        attendanceFilters={attendanceFilters}
        searchParams={searchParams}
      />
    </div>
  );
}
