import { reportTabs } from './financialReportOptions.js';

export default function FinancialReportFilters({ tabs = reportTabs, activeTab, onChange }) {
  return (
    <nav
      className="mb-8 flex gap-5 overflow-x-auto border-b border-border-subtle"
      aria-label="Secciones de reportes"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`shrink-0 border-b-2 px-1 pb-3 pt-1 text-sm font-semibold transition-colors ${
            activeTab === tab.id
              ? 'border-brand-primary text-text-primary'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
