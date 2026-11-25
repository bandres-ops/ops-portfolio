import { TABS } from '../../../utils/eventConfiguration/TABS.js';
export function SettingsNav({ activeTab, onTabChange }) {
  return (
    <nav
      aria-label="Secciones de configuración"
      className="h-fit rounded-xl border border-border bg-surface/60 p-2"
    >
      {TABS.map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          aria-current={activeTab === id ? 'page' : undefined}
          onClick={() => onTabChange(id)}
          className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-4 text-left text-base font-medium ${
            activeTab === id
              ? 'bg-brand-primary/15 text-brand-primary shadow-[inset_3px_0_0_0_var(--color-brand-primary)]'
              : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
          }`}
        >
          <Icon size={19} aria-hidden="true" />
          <span className="flex-1">{label}</span>
          {id === 'integrations' && (
            <span className="rounded-full border border-warning/60 px-2 py-0.5 text-[10px] text-warning">
              Enterprise
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
