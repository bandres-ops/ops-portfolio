import LegacyEventStatStrips from './LegacyEventStatStrips.jsx';
import LegacyEventFinancialMetrics from './LegacyEventFinancialMetrics.jsx';
import LegacyEventCharts from './LegacyEventCharts.jsx';
import LegacyEventAddonTable from './LegacyEventAddonTable.jsx';
import { useMemo } from 'react';
import EventReportSummary from './EventReportSummary.jsx';

export default function EventFinancialSummary({ report, collectionRate }) {
  const isEventView = true;
  const categoryCards = useMemo(() => (report?.ticketCategories || []).slice(0, 8), [report]);
  const monthlyCards = report?.monthly || [];
  return (
    <>
      <EventReportSummary report={report} collectionRate={collectionRate} />
      <div className="hidden" aria-hidden="true">
        {/* ── Stat Strips ── */}
        <LegacyEventStatStrips report={report} />
        <LegacyEventFinancialMetrics report={report} />

        {/* ── Main Layout ── */}
        <LegacyEventCharts
          isEventView={isEventView}
          categoryCards={categoryCards}
          monthlyCards={monthlyCards}
          report={report}
        />

        {/* ── Addons Table ── */}
        <LegacyEventAddonTable isEventView={isEventView} report={report} />
      </div>
    </>
  );
}
