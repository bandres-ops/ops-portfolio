import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Input } from '../ui/Input';

export default function CheckpointEditorDialog({ checkpoint, locationLabel, saving, onClose, onChange, onSubmit, onChangeLocation, attendanceControls = [], allowAttendance = false }) {
  const isEditing = Boolean(checkpoint?.id);
  const attendanceEnabled = Boolean(checkpoint?.attendanceEnabled || checkpoint?.attendanceControlId);
  const availableControls = attendanceControls.filter((control) =>
    !control.checkpointId || String(control.checkpointId) === String(checkpoint?.id),
  );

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
        {allowAttendance && <section className="rounded-xl border border-border-subtle bg-background p-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={attendanceEnabled}
              disabled={saving}
              onChange={(event) => onChange({
                ...checkpoint,
                attendanceEnabled: event.target.checked,
                attendanceControlId: event.target.checked ? checkpoint?.attendanceControlId || '' : '',
              })}
              className="mt-0.5 accent-brand-primary"
            />
            <span><strong>Registrar asistencia en este punto</strong><span className="mt-1 block text-xs text-text-secondary">Al guardar, se crea un padrón para escanear entradas y seguir quién ya pasó.</span></span>
          </label>
          {attendanceEnabled && <label className="mt-3 block text-sm text-text-secondary">
            Padrón de asistencia
            <select
              value={checkpoint?.attendanceControlId || '__new__'}
              disabled={saving}
              onChange={(event) => onChange({ ...checkpoint, attendanceControlId: event.target.value === '__new__' ? '' : event.target.value, attendanceEnabled: true })}
              className="mt-1 w-full rounded-lg border border-border bg-input-background px-3 py-2 text-text-primary"
            >
              <option value="__new__">Crear un padrón nuevo con este punto</option>
              {availableControls.map((control) => <option key={control.id} value={control.id}>{control.position}. {control.name} · {control.status === 'OPEN' ? 'En curso' : control.status === 'CLOSED' ? 'Cerrado' : 'Sin iniciar'}</option>)}
            </select>
            <span className="mt-1 block text-xs text-text-muted">Los padrones anteriores solo aparecen como opciones cuando no están asociados a otro punto.</span>
          </label>}
        </section>}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="primary" isLoading={saving}>Guardar</Button>
        </div>
      </form>
    </Dialog>
  );
}
