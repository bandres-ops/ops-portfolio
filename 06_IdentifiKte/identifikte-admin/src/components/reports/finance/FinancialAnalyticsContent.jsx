import { FeatureGate } from '../../entitlements/FeatureGate';
import { FEATURE_CODES } from '../../../services/featureEntitlementService';
import OperationalAnalyticsContent from '../OperationalAnalyticsContent';
import OrganizationAnalyticsSection from '../OrganizationAnalyticsSection';
import { AnalyticsContent } from '../../../pages/AdvancedAnalyticsPage';
export default function FinancialAnalyticsContent({
  activeReportTab,
  isEventView,
  eventId,
  setSearchParams,
  report,
  attendanceFilters,
  searchParams,
}) {
  return activeReportTab === 'sales' ? null : isEventView && activeReportTab === 'operations' ? (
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
  );
}
