import { Field } from '../editors/automationFields.jsx';
import { inputClass } from '../editors/automationFields.jsx';
export default function LegacyAutomationTriggerSection({
  draft,
  setDraft,
  triggerCatalog,
  vehicleAllowed,
  trigger,
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <p className="mb-3 text-xs font-bold uppercase tracking-[.18em] text-brand-primary">CUANDO</p>
      <Field label="Disparador">
        <select
          value={draft.triggerType}
          onChange={(e) => setDraft({ ...draft, triggerType: e.target.value })}
          className={inputClass}
        >
          {triggerCatalog.map((item) => (
            <option
              key={item.code || item.id}
              value={item.code || item.id}
              disabled={String(item.code || item.id).startsWith('vehicle.') && !vehicleAllowed}
            >
              {item.label || item.code}
              {String(item.code || item.id).startsWith('vehicle.') && !vehicleAllowed ? ' · Enterprise' : ''}
            </option>
          ))}
        </select>
      </Field>
      <p className="mt-2 text-xs text-text-secondary">
        {trigger?.label || draft.triggerType} · {trigger?.code || draft.triggerType}
      </p>
    </section>
  );
}
