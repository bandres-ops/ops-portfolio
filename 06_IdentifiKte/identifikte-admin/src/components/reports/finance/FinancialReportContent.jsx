import FinancialReportTabContent from './FinancialReportTabContent.jsx';

import OrganizationFinancialSummary from '../OrganizationFinancialSummary';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import EventFinancialSummary from '../EventFinancialSummary';
export default function FinancialReportContent({
  activeReportTab,
  isEventView,
  eventId,
  report,
  setSearchParams,
  attendanceFilters,
  searchParams,
  activeEventCount,
  collectionRate,
}) {
  return activeReportTab !== 'summary' ? (
    <FinancialReportTabContent
      isEventView={isEventView}
      activeReportTab={activeReportTab}
      eventId={eventId}
      report={report}
      setSearchParams={setSearchParams}
      attendanceFilters={attendanceFilters}
      searchParams={searchParams}
    />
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
  );
}
