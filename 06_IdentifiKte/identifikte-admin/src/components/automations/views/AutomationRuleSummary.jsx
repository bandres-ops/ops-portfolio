import { Bell } from 'lucide-react';
import { Eye } from 'lucide-react';
import { Info } from 'lucide-react';
export default function AutomationRuleSummary({ trigger, draft, preview }) {
  return (
    <aside className="rounded-xl border border-border bg-surface p-5 xl:sticky xl:top-6">
      <div className="flex items-center gap-2 text-brand-primary">
        <Bell size={20} />
        <h2 className="text-lg font-semibold text-text-primary">Resumen de la regla</h2>
      </div>
      <div className="mt-5 rounded-lg border border-border bg-background p-5 text-lg font-semibold leading-7 text-text-primary">
        Cuando se {trigger?.label?.toLowerCase() || 'active el evento'},{' '}
        {draft.steps.length
          ? `ejecutá ${draft.steps.length === 1 ? 'una acción' : `${draft.steps.length} acciones`}`
          : 'definí qué debe suceder'}
        .
      </div>
      <div className="my-5 border-t border-border" />
      <div className="flex items-center gap-2 text-sm font-semibold text-brand-primary">
        <Eye size={17} /> Vista previa de la regla
      </div>
      <p className="mt-3 text-sm leading-6 text-text-secondary">{preview}</p>
      <div className="mt-5 flex gap-2 rounded-lg bg-background p-3 text-xs leading-5 text-text-secondary">
        <Info className="mt-0.5 shrink-0" size={15} /> Este es un resumen en lenguaje natural. La regla se
        guardará con la configuración que definiste.
      </div>
    </aside>
  );
}
