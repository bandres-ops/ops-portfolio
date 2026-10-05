export function subscribeToCheckpointAlerts(socket, { eventId, onEnter, onExit, onAlert } = {}) {
  const handleAlert = (alert) => {
    if (!alert?.eventId || String(alert.eventId) !== String(eventId)) return;
    onAlert?.(alert);
    if (alert.type === 'enter') onEnter?.(alert);
    else if (alert.type === 'exit') onExit?.(alert);
  };

  socket.on('geofence:alert', handleAlert);
  return () => socket.off('geofence:alert', handleAlert);
}

export const checkpointEnteredToastMessage = (alert) =>
  `Checkpoint cruzado — ${alert?.staffName || 'Staff'} acaba de cruzar ${alert?.checkpointName || 'un checkpoint'}`;

export const handleCheckpointEntry = (alert, { toast, refreshHistory } = {}) => {
  if (alert?.type === 'enter') toast?.success(checkpointEnteredToastMessage(alert), 6500);
  refreshHistory?.();
};
