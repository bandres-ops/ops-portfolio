import { inputClass } from '../editors/automationFields.jsx';
export default function AutomationTriggerSection({
  draft,
  setDraft,
  triggerCatalog,
  vehicleAllowed,
  trigger,
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
          2
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-text-primary">CUANDO</h2>
          <p className="mt-1 text-sm text-text-secondary">Seleccioná el evento que activa la regla.</p>
          <select
            value={draft.triggerType}
            onChange={(e) => setDraft({ ...draft, triggerType: e.target.value })}
            className={`${inputClass} mt-4`}
          >
            {triggerCatalog.map((item) => (
              <option
                key={item.code || item.id}
                value={item.code || item.id}
                disabled={String(item.code || item.id).startsWith('vehicle.') && !vehicleAllowed}
              >
                {item.label || item.code}
                {String(item.code || item.id).startsWith('vehicle.') && !vehicleAllowed
                  ? ' · Enterprise'
                  : ''}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-text-muted">{trigger?.code || draft.triggerType}</p>
        </div>
      </div>
    </section>
  );
}
