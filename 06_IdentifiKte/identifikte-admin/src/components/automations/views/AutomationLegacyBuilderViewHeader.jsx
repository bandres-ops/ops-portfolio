import { X } from 'lucide-react';
export default function AutomationLegacyBuilderViewHeader({ initial, onCancel }) {
  return (
    <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
          Builder de automatizaciones
        </p>
        <h1 className="mt-1 text-2xl font-bold text-text-primary">
          {initial?.id ? 'Editar automatización' : 'Nueva automatización'}
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Configurá tu regla con una estructura clara y sin código.
        </p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        aria-label="Cerrar"
        title="Cerrar"
        className="rounded-lg p-2 text-text-secondary hover:bg-surface"
      >
        <X size={20} />
      </button>
    </header>
  );
}
