import { useSearchParams } from 'react-router-dom';
import { reportTabs } from '../components/reports/financialReportOptions.js';
import { organizationReportTabs } from '../components/reports/financialReportOptions.js';
export function useFinancialReportNavigation({ eventId }) {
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
  return {
    searchParams,
    setSearchParams,
    isEventView,
    attendanceFilters,
    availableReportTabs,
    activeReportTab,
    isOperationReport,
  };
}
