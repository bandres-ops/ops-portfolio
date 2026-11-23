import api from '../services/api';
import { addAttendanceSummary } from './operationalCheckpointData.js';
export async function createOperationalAttendanceControl({
  attendanceControls,
  eventId,
  normalized,
  setAttendanceControls,
  next,
  saveCheckpoints,
  setCheckpoints,
  toast,
}) {
  try {
    const nextPosition =
      Math.max(0, ...attendanceControls.map((control) => Number(control.position) || 0)) + 1;
    const created = await api.post(`/api/events/${eventId}/attendance-controls`, {
      name: normalized.name,
      position: nextPosition,
    });
    const controlId = created.data?.data?.control?.id;
    if (!controlId) throw new Error('No se recibió el identificador del padrón.');
    setAttendanceControls((current) => [...current, created.data.data.control]);
    const linked = next.map((checkpoint) =>
      checkpoint.id === normalized.id ? { ...checkpoint, attendanceControlId: controlId } : checkpoint
    );
    if (await saveCheckpoints(linked)) {
      const { data } = await api.get(`/api/events/${eventId}/attendance-controls`);
      const rows = data?.data?.items || [];
      setAttendanceControls(rows);
      setCheckpoints(addAttendanceSummary(linked, rows));
      toast.success('Punto de control y asistencia configurados.');
    } else {
      toast.error('El punto se guardó, pero no se pudo asociar el padrón. Editalo para volver a vincularlo.');
    }
  } catch (requestError) {
    toast.error(
      requestError.response?.data?.error?.message ||
        'El punto se guardó, pero no se pudo crear su padrón de asistencia. Podés editarlo e intentarlo de nuevo.'
    );
  }
}
