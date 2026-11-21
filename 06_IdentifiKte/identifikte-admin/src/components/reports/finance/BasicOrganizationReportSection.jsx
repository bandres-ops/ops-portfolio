import { deriveLegacyOrganizationSalesMetrics } from './legacyOrganizationSalesMetrics.js';
import LegacyOrganizationSalesSection from './LegacyOrganizationSalesSection.jsx';
import OrganizationFinanceReport from './OrganizationFinanceReport.jsx';

import { formatCount } from '../../../utils/financialReportFormatting.js';
export default function BasicOrganizationReportSection({ tab, report }) {
  if (tab === 'sales') return <OrganizationFinanceReport report={report} />;
  if (tab === 'sales') {
    const { sources, totalSources, financeCards } = deriveLegacyOrganizationSalesMetrics({ report });
    return (
      <LegacyOrganizationSalesSection
        financeCards={financeCards}
        report={report}
        sources={sources}
        totalSources={totalSources}
      />
    );
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <h2 className="mb-1 text-base font-semibold text-text-primary">Asistencia básica</h2>
      <p className="mb-5 text-xs text-text-secondary">Datos agregados disponibles para todos los planes.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Inscripciones con check-in</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">{formatCount(report.summary?.checkIns)}</p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Entradas emitidas</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {formatCount(report.summary?.ticketsPaid)}
          </p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Tasa de asistencia</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {report.summary?.attendanceRate == null
              ? '—'
              : `${Math.round(report.summary.attendanceRate * 100)}%`}
          </p>
        </div>
      </div>
    </section>
  );
}
