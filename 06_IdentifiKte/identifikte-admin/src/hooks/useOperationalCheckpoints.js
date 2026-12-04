import { getOperationalAttendanceRows } from '../utils/operationalAttendanceRows.js';
import { useOperationalCheckpointSubmission } from './useOperationalCheckpointSubmission.js';
import { addAttendanceSummary } from '../utils/operationalCheckpointData.js';
import { useState, useCallback } from 'react';
import api from '../services/api';
import { useConfirm } from '../context/ConfirmContext';

export function useOperationalCheckpoints({
  eventId,
  checkpointsStatus,
  checkpointsAllowed,
  canManageRoutes,
  canUpdateCheckpoints,
  routes,
  toast,
}) {
  const confirm = useConfirm();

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
    const attendanceRows = getOperationalAttendanceRows(attendanceResult);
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
    async (id) => {
      if (!(await confirm({
        title: 'Eliminar punto de control',
        description: '¿Eliminar este punto de control?',
        confirmLabel: 'Eliminar',
        confirmVariant: 'destructive',
      }))) return;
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
    [routes, checkpoints, saveCheckpoints, confirm]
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

  const { submitCheckpoint } = useOperationalCheckpointSubmission({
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
  });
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
