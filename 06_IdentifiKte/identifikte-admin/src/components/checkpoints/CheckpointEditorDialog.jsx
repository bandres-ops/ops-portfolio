import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Input } from '../ui/Input';

export default function CheckpointEditorDialog({ checkpoint, saving, onClose, onChange, onSubmit }) {
  const isEditing = Boolean(checkpoint?.id);

  return (
    <Dialog
      isOpen={Boolean(checkpoint)}
      onClose={() => !saving && onClose()}
      title={isEditing ? 'Editar checkpoint' : 'Nuevo checkpoint'}
      description="Usá las coordenadas y el radio que soporta la configuración del evento."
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
          Descripción
          <textarea
            className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary"
            value={checkpoint?.description || ''}
            onChange={(event) => onChange({ ...checkpoint, description: event.target.value })}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Latitud" type="number" step="any" required value={checkpoint?.lat || ''} onChange={(event) => onChange({ ...checkpoint, lat: event.target.value })} />
          <Input label="Longitud" type="number" step="any" required value={checkpoint?.lng || ''} onChange={(event) => onChange({ ...checkpoint, lng: event.target.value })} />
          <Input label="Radio (m)" type="number" min="1" step="1" required value={checkpoint?.radius || ''} onChange={(event) => onChange({ ...checkpoint, radius: event.target.value })} />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="primary" isLoading={saving}>Guardar</Button>
        </div>
      </form>
    </Dialog>
  );
}
