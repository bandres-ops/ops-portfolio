import { useState, useCallback } from 'react';
import api from '../services/api';
import { getCheckpointEditorCoordinates } from './useMapSearchLocation';
const addAttendanceSummary = (checkpointList, controls) =>
  checkpointList.map((checkpoint) => {
    const control = controls.find((item) => String(item.id) === String(checkpoint.attendanceControlId));
    return {
      ...checkpoint,
      attendanceSummary: control
        ? {
            expected: Number(control.expected || 0),
            present: Number(control.present || 0),
            pending: Number(control.pending || 0),
            status: control.status,
          }
        : null,
    };
  });
export function useOperationalCheckpoints({
  eventId,
  checkpointsStatus,
  checkpointsAllowed,
  canManageRoutes,
  canUpdateCheckpoints,
  routes,
  toast,
}) {
  const [checkpoints, setCheckpoints] = useState([]);

  const [attendanceControls, setAttendanceControls] = useState([]);

  const [editor, setEditor] = useState(null);

  const [routeGuard, setRouteGuard] = useState(null);

  const [routeBusy, setRouteBusy] = useState(false);

  const [savingCheckpoints, setSavingCheckpoints] = useState(false);

  const [checkpointError, setCheckpointError] = useState('');

  const loadCheckpointSnapshot = useCallback(async () => {
    const requests = [];
    const checkpointIndex =
      checkpointsStatus === 'ready' && checkpointsAllowed
        ? requests.push(api.get(`/api/events/${eventId}/settings/checkpoints`)) - 1
        : -1;
    const attendanceIndex = canManageRoutes
      ? requests.push(api.get(`/api/events/${eventId}/attendance-controls`)) - 1
      : -1;
    const results = await Promise.allSettled(requests);
    return {
      checkpointsResult: checkpointIndex === -1 ? null : results[checkpointIndex],
      attendanceResult: attendanceIndex === -1 ? null : results[attendanceIndex],
    };
  }, [eventId, checkpointsStatus, checkpointsAllowed, canManageRoutes]);
  const applyCheckpointSnapshot = useCallback(({ checkpointsResult, attendanceResult }) => {
    const attendanceRows =
      attendanceResult?.status === 'fulfilled' ? attendanceResult.value.data?.data?.items || [] : [];
    if (checkpointsResult?.status === 'fulfilled')
      setCheckpoints(
        addAttendanceSummary(checkpointsResult.value.data?.data?.checkpoints || [], attendanceRows)
      );
    else if (checkpointsResult?.status === 'rejected') {
      setCheckpoints([]);
      setCheckpointError(
        checkpointsResult.reason?.response?.data?.error?.message || 'No pudimos cargar los checkpoints.'
      );
    }
    if (attendanceResult?.status === 'fulfilled') setAttendanceControls(attendanceRows);
    else if (attendanceResult?.status === 'rejected') setAttendanceControls([]);
  }, []);

  const saveCheckpoints = useCallback(
    async (newCheckpoints) => {
      setSavingCheckpoints(true);
      try {
        await api.patch(`/api/events/${eventId}/settings/checkpoints`, { checkpoints: newCheckpoints });
        setCheckpoints(addAttendanceSummary(newCheckpoints, attendanceControls));
        toast.success('Checkpoints guardados exitosamente');
        return true;
      } catch {
        toast.error('Error guardando checkpoints');
        return false;
      } finally {
        setSavingCheckpoints(false);
      }
    },
    [eventId, attendanceControls, toast]
  );

  const deleteCheckpoint = useCallback(
    (id) => {
      if (!window.confirm('¿Eliminar este punto de control?')) return;
      const linked = routes.filter((route) =>
        (route.checkpoint_items || route.checkpoints || []).some(
          (item) => String(item.checkpointId || item.id || item.checkpoint_id) === String(id)
        )
      );
      if (linked.length) {
        setRouteGuard({
          checkpoint: checkpoints.find((checkpoint) => String(checkpoint.id) === String(id)),
          routes: linked,
        });
        return;
      }
      const next = checkpoints.filter((c) => c.id !== id);
      saveCheckpoints(next);
    },
    [routes, checkpoints, saveCheckpoints]
  );

  const deleteRoutesAndCheckpoint = useCallback(async () => {
    setRouteBusy(true);
    try {
      await Promise.all(
        routeGuard.routes.map((route) => api.delete(`/api/events/${eventId}/operations/routes/${route.id}`))
      );
      setRouteGuard(null);
      await saveCheckpoints(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
    } finally {
      setRouteBusy(false);
    }
  }, [eventId, routeGuard, checkpoints, saveCheckpoints]);

  const replaceCheckpointAndDelete = useCallback(
    async (replacementByRoute) => {
      setRouteBusy(true);
      try {
        await Promise.all(
          routeGuard.routes.map((route) => {
            const currentIds = (route.checkpoint_items || route.checkpoints || []).map((item) =>
              String(item.checkpointId || item.id || item.checkpoint_id)
            );
            const checkpointIds = currentIds.map((checkpointId) =>
              checkpointId === String(routeGuard.checkpoint.id) ? replacementByRoute[route.id] : checkpointId
            );
            return api.patch(`/api/events/${eventId}/operations/routes/${route.id}`, { checkpointIds });
          })
        );
        setRouteGuard(null);
        await saveCheckpoints(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
      } finally {
        setRouteBusy(false);
      }
    },
    [eventId, routeGuard, checkpoints, saveCheckpoints]
  );

  const submitCheckpoint = useCallback(
    async (editor, onSaved) => {
      if (!editor || !canUpdateCheckpoints) return;

      const { lat, lng } = getCheckpointEditorCoordinates(editor);
      const radius = Number(editor.radius);
      if (
        !editor.name?.trim() ||
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180 ||
        !Number.isFinite(radius) ||
        radius <= 0
      ) {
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
              toast.error(
                'El punto se guardó, pero no se pudo asociar el padrón. Editalo para volver a vincularlo.'
              );
            }
          } catch (requestError) {
            toast.error(
              requestError.response?.data?.error?.message ||
                'El punto se guardó, pero no se pudo crear su padrón de asistencia. Podés editarlo e intentarlo de nuevo.'
            );
          }
        }
        setEditor(null);
        onSaved?.();
      }
    },
    [canUpdateCheckpoints, toast, attendanceControls, checkpoints, eventId, saveCheckpoints]
  );
  return {
    checkpoints,
    attendanceControls,
    editor,
    setEditor,
    routeGuard,
    setRouteGuard,
    routeBusy,
    savingCheckpoints,
    checkpointError,
    setCheckpointError,
    loadCheckpointSnapshot,
    applyCheckpointSnapshot,
    saveCheckpoints,
    deleteCheckpoint,
    deleteRoutesAndCheckpoint,
    replaceCheckpointAndDelete,
    submitCheckpoint,
  };
}
