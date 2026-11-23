import { inputClass } from '../editors/automationFields.jsx';
export default function AutomationRuleNameSection({ draft, setDraft }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
          1
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-text-primary">Nombre de la regla</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Un nombre claro te ayuda a identificarla después.
          </p>
          <input
            autoFocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="Ej. Avisar incidente crítico"
            className={`${inputClass} mt-4`}
          />
          <p className="mt-2 text-right text-xs text-text-muted">{draft.name.length}/100</p>
        </div>
      </div>
    </section>
  );
}
