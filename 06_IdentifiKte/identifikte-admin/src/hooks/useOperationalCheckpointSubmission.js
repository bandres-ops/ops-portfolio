import { isInvalidOperationalCheckpoint } from '../utils/isInvalidOperationalCheckpoint.js';
import { createOperationalAttendanceControl } from '../utils/createOperationalAttendanceControl.js';
import { useCallback } from 'react';
import { getCheckpointEditorCoordinates } from './useMapSearchLocation';

export function useOperationalCheckpointSubmission({
  canUpdateCheckpoints,
  toast,
  crypto,
  checkpoints,
  saveCheckpoints,
  attendanceControls,
  eventId,
  setAttendanceControls,
  setCheckpoints,
  setEditor,
}) {
  const submitCheckpoint = useCallback(
    async (editor, onSaved) => {
      if (!editor || !canUpdateCheckpoints) return;

      const { lat, lng } = getCheckpointEditorCoordinates(editor);
      const radius = Number(editor.radius);
      if (isInvalidOperationalCheckpoint({ editor, lat, lng, radius })) {
        toast.error('Completá un nombre, coordenadas válidas y un radio mayor a cero.');
        return;
      }

      const checkpointId = editor.id || crypto.randomUUID();
      const normalized = {
        id: checkpointId,
        name: editor.name.trim(),
        description: editor.description?.trim() || '',
        lat,
        lng,
        radius,
        ...(editor.attendanceControlId ? { attendanceControlId: editor.attendanceControlId } : {}),
      };
      const createAttendance = Boolean(editor.attendanceEnabled && !editor.attendanceControlId);
      const next = editor.id
        ? checkpoints.map((checkpoint) => (checkpoint.id === editor.id ? normalized : checkpoint))
        : [...checkpoints, normalized];
      if (await saveCheckpoints(next)) {
        if (createAttendance) {
          await createOperationalAttendanceControl({
            attendanceControls,
            eventId,
            normalized,
            setAttendanceControls,
            next,
            saveCheckpoints,
            setCheckpoints,
            toast,
          });
        }
        setEditor(null);
        onSaved?.();
      }
    },
    [
      canUpdateCheckpoints,
      toast,
      attendanceControls,
      checkpoints,
      eventId,
      saveCheckpoints,
      crypto,
      setAttendanceControls,
      setCheckpoints,
      setEditor,
    ]
  );
  return { submitCheckpoint };
}
