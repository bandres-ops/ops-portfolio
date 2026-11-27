import { Field } from '../editors/automationFields.jsx';
import { inputClass } from '../editors/automationFields.jsx';
export default function LegacyAutomationIdentitySection({ draft, setDraft, scope }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Nombre de la automatización">
          <input
            autoFocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="Ej. Avisar incidente crítico"
            className={inputClass}
          />
        </Field>
        <div className="rounded-lg bg-background px-3 py-2 text-xs text-text-secondary">
          Alcance
          <br />
          <strong className="text-text-primary">
            {scope === 'ORGANIZATION' ? 'Toda la organización' : 'Este evento'}
          </strong>
        </div>
      </div>
      {scope === 'ORGANIZATION' && (
        <p className="mt-3 text-sm text-text-secondary">
          Esta automatización puede ejecutarse en varios eventos de la organización. Usá la condición Evento
          para limitar su alcance.
        </p>
      )}
    </section>
  );
}
