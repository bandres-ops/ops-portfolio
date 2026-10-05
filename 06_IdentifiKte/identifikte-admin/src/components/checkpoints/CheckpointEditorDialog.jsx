import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Input } from '../ui/Input';

export default function CheckpointEditorDialog({ checkpoint, locationLabel, saving, onClose, onChange, onSubmit, onChangeLocation }) {
  const isEditing = Boolean(checkpoint?.id);

  return (
    <Dialog
      isOpen={Boolean(checkpoint)}
      onClose={() => !saving && onClose()}
      title={isEditing ? 'Editar checkpoint' : 'Nuevo checkpoint'}
      description={isEditing ? 'Ajustá el nombre o cambiá su ubicación desde el mapa.' : 'Elegí la ubicación en el mapa y nombrá el punto de control.'}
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
        <p className="rounded-lg bg-brand-primary/10 px-3 py-2 text-xs text-text-secondary">
          {locationLabel
            ? <>Ubicación tomada de la búsqueda: <strong>{locationLabel}</strong> ({checkpoint?.lat}, {checkpoint?.lng}).</>
            : 'La ubicación se elige directamente haciendo clic en el mapa. El área operativa se aplica automáticamente.'}
        </p>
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
