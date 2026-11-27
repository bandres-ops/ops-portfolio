import { Dialog } from '../ui/Dialog';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../ui/Button';
export default function ScannerIncidentDialog({
  incidentDialogOpen,
  incidentSaving,
  setIncidentDialogOpen,
  submitIncident,
  incidentForm,
  setIncidentForm,
}) {
  return (
    <Dialog
      isOpen={incidentDialogOpen}
      onClose={() => !incidentSaving && setIncidentDialogOpen(false)}
      className="w-full max-w-md !bg-[#1A1E1F] border border-[#30383A] rounded-3xl p-0 overflow-hidden"
    >
      <form onSubmit={submitIncident}>
        <div className="border-b border-[#30383A] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EF5B5B]/15 text-[#EF5B5B]">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#F5F7F6]">Reportar incidente</h2>
              <p className="text-sm text-[#A7AFAC]">Quedará registrado y se notificará a administración.</p>
            </div>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">
              Tipo
              <select
                value={incidentForm.type}
                onChange={(e) => setIncidentForm((current) => ({ ...current, type: e.target.value }))}
                className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6]"
              >
                <option value="MEDICAL">Médico</option>
                <option value="SECURITY">Seguridad</option>
                <option value="LOGISTICS">Logística</option>
                <option value="LOST_PERSON">Persona perdida</option>
                <option value="VEHICLE">Vehículo</option>
                <option value="INFRASTRUCTURE">Infraestructura</option>
                <option value="OTHER">Otro</option>
              </select>
            </label>
            <label className="text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">
              Gravedad
              <select
                value={incidentForm.severity}
                onChange={(e) => setIncidentForm((current) => ({ ...current, severity: e.target.value }))}
                className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6]"
              >
                <option value="LOW">Baja</option>
                <option value="MEDIUM">Media</option>
                <option value="HIGH">Alta</option>
                <option value="CRITICAL">Crítica</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">
            Título
            <input
              required
              maxLength="120"
              value={incidentForm.title}
              onChange={(e) => setIncidentForm((current) => ({ ...current, title: e.target.value }))}
              placeholder="Ej. Persona necesita asistencia"
              className="mt-2 w-full rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6] placeholder-[#747D79]"
            />
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-[#A7AFAC]">
            Nota opcional
            <textarea
              maxLength="2000"
              rows="3"
              value={incidentForm.description}
              onChange={(e) => setIncidentForm((current) => ({ ...current, description: e.target.value }))}
              placeholder="Qué pasó y cualquier dato útil"
              className="mt-2 w-full resize-none rounded-xl border border-[#30383A] bg-[#121416] px-3 py-3 text-sm text-[#F5F7F6] placeholder-[#747D79]"
            />
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-[#30383A] bg-[#121416] p-3 text-sm text-[#F5F7F6]">
            <input
              type="checkbox"
              checked={incidentForm.includeLocation}
              onChange={(e) =>
                setIncidentForm((current) => ({ ...current, includeLocation: e.target.checked }))
              }
              className="h-4 w-4 accent-[#22B982]"
            />{' '}
            Adjuntar mi ubicación si está disponible
          </label>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#30383A] p-5">
          <Button
            type="button"
            variant="outline"
            disabled={incidentSaving}
            onClick={() => setIncidentDialogOpen(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={incidentSaving}>
            {incidentSaving ? 'Enviando…' : 'Registrar incidente'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
