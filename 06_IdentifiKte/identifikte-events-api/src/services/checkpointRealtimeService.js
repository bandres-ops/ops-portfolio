const CHECKPOINT_CROSSING_EVENT = 'geofence:alert';

const emitCheckpointCrossings = (io, eventId, transitions = []) => {
  if (!io || typeof io.to !== 'function') return 0;
  let emitted = 0;

  for (const transition of transitions) {
    if (!eventId || !transition?.eventId || String(transition.eventId) !== String(eventId) || !transition.checkpointId || !transition.staffId) continue;
    const payload = {
      eventId: String(eventId),
      type: transition.type || 'enter',
      checkpointId: String(transition.checkpointId),
      checkpointName: String(transition.checkpointName || 'Checkpoint'),
      staffId: String(transition.staffId),
      staffName: String(transition.staffName || 'Staff'),
      crossedAt: transition.crossedAt,
    };
    io.to(`event:${payload.eventId}:locations`).emit(CHECKPOINT_CROSSING_EVENT, payload);
    emitted += 1;
  }

  return emitted;
};

module.exports = { CHECKPOINT_CROSSING_EVENT, emitCheckpointCrossings };
