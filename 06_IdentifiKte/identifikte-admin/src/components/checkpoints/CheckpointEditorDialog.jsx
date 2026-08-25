import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Input } from '../ui/Input';

export default function CheckpointEditorDialog({ checkpoint, saving, onClose, onChange, onSubmit, onChangeLocation }) {
  const isEditing = Boolean(checkpoint?.id);
  const radius = Number(checkpoint?.radius) || 50;

  return (
    <Dialog
      isOpen={Boolean(checkpoint)}
      onClose={() => !saving && onClose()}
      title={isEditing ? 'Editar checkpoint' : 'Nuevo checkpoint'}
      description={isEditing ? 'Ajustá los datos del punto de control o cambiá su ubicación desde el mapa.' : 'Nombrá el lugar y definí el área que querés supervisar.'}
      size="drawer"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Nombre"
          required
          value={checkpoint?.name || ''}
          onChange={(event) => onChange({ ...checkpoint, name: event.target.value })}
        />
        <label className="block text-sm text-text-secondary">
          Descripción <span className="text-text-muted">(opcional)</span>
          <textarea
            className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary"
            value={checkpoint?.description || ''}
            onChange={(event) => onChange({ ...checkpoint, description: event.target.value })}
          />
        </label>
        <div className="rounded-xl border border-border-subtle bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-text-primary">Área de cobertura</p>
              <p className="mt-1 text-xs text-text-secondary">El círculo se actualiza sobre el mapa.</p>
            </div>
            <span className="text-sm font-bold text-brand-primary">{radius} m</span>
          </div>
          <input
            aria-label="Área de cobertura en metros"
            className="mt-4 w-full accent-brand-primary"
            type="range"
            min="10"
            max="1000"
            step="5"
            value={Math.min(1000, Math.max(10, radius))}
            onChange={(event) => onChange({ ...checkpoint, radius: event.target.value })}
          />
          <div className="mt-3 flex items-center gap-2">
            <label htmlFor="checkpoint-radius-number" className="text-xs text-text-secondary">Metros</label>
            <input
              id="checkpoint-radius-number"
              aria-label="Área de cobertura en metros"
              className="h-8 w-24 rounded-lg border border-border bg-input-background px-2 text-sm text-text-primary"
              type="number"
              min="1"
              step="1"
              value={radius}
              onChange={(event) => onChange({ ...checkpoint, radius: event.target.value })}
            />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-text-muted">
            <span>10 m</span>
            <span>1000 m</span>
          </div>
        </div>
        {isEditing && onChangeLocation && (
          <Button type="button" variant="outline" onClick={onChangeLocation} disabled={saving} className="w-full">
            Cambiar ubicación en el mapa
          </Button>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="primary" isLoading={saving}>Guardar</Button>
        </div>
      </form>
    </Dialog>
  );
}
