import { ConditionGroup } from '../conditions/ConditionGroup.jsx';
export default function LegacyAutomationConditionsSection({ advanced, draft, usableFields, setDraft }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">SI</p>
        <span className="text-xs text-text-muted">{advanced ? 'Función avanzada' : 'Regla simple'}</span>
      </div>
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
    </section>
  );
}
