import { ConditionGroup } from '../conditions/ConditionGroup.jsx';
import { Info } from 'lucide-react';
export default function AutomationConditionsSection({ draft, usableFields, setDraft }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
          3
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-text-primary">
            SOLO SI <span className="text-sm font-normal text-text-muted">(opcional)</span>
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Agregá condiciones para que la regla se ejecute sólo en ciertos casos.
          </p>
          <div className="mt-4">
            <ConditionGroup
              node={draft.conditionTree}
              fields={
                usableFields.length
                  ? usableFields
                  : [
                      {
                        id: 'event.id',
                        label: 'Evento',
                        dataType: 'ENTITY',
                        allowedOperators: ['EQ', 'IN'],
                      },
                    ]
              }
              depth={0}
              maxDepth={5}
              onChange={(conditionTree) => setDraft({ ...draft, conditionTree })}
            />
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-text-secondary">
            <Info size={15} /> Si no agregás condiciones, se ejecutará siempre.
          </div>
        </div>
      </div>
    </section>
  );
}
