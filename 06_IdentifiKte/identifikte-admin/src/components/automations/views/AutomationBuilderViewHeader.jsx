import { ArrowLeft } from 'lucide-react';
import { Button } from '../../ui/Button';
export default function AutomationBuilderViewHeader({ onCancel, initial, setDraft, draft, save, saving }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-5 border-b border-border pb-6">
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="mb-4 flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft size={16} /> Automatizaciones
        </button>
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">
          {initial?.id ? 'Editar automatización' : 'Nueva automatización'}
        </h1>
        <p className="mt-2 text-base text-text-secondary">
          Definí cuándo se ejecuta y qué acciones realizar. En simples pasos.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setDraft({ ...draft, enabled: !draft.enabled })}
          className="flex items-center gap-2 text-sm font-semibold text-text-primary"
          aria-pressed={draft.enabled}
        >
          <span
            className={`relative h-7 w-12 rounded-full border transition ${
              draft.enabled ? 'border-brand-primary bg-brand-primary' : 'border-border bg-surface'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                draft.enabled ? 'left-6' : 'left-0.5'
              }`}
            />
          </span>{' '}
          Activa
        </button>
        <Button onClick={save} disabled={saving} isLoading={saving}>
          Guardar regla
        </Button>
      </div>
    </header>
  );
}
