import { describe, expect, it, vi } from 'vitest';
import { checkpointEnteredToastMessage, handleCheckpointEntry, subscribeToCheckpointAlerts } from '../checkpointAlerts';

function createSocket() {
  const listeners = new Map();
  return {
    on: vi.fn((name, listener) => listeners.set(name, listener)),
    off: vi.fn((name, listener) => {
      if (listeners.get(name) === listener) listeners.delete(name);
    }),
    emit: (name, payload) => listeners.get(name)?.(payload),
  };
}

describe('checkpoint realtime alerts', () => {
  it('shows staff and checkpoint names in the in-app toast copy', () => {
    expect(checkpointEnteredToastMessage({ staffName: 'Ale', checkpointName: 'Catedral' }))
      .toBe('Checkpoint cruzado — Ale acaba de cruzar Catedral');
  });

  it('refreshes persisted checkpoint history when a crossing toast arrives', () => {
    const toast = { success: vi.fn() };
    const refreshHistory = vi.fn();
    handleCheckpointEntry({ type: 'enter', staffName: 'Ale', checkpointName: 'Catedral' }, { toast, refreshHistory });
    expect(toast.success).toHaveBeenCalledWith('Checkpoint cruzado — Ale acaba de cruzar Catedral', 6500);
    expect(refreshHistory).toHaveBeenCalledTimes(1);
  });

  it('isolates events by eventId and allows multiple crossings', () => {
    const socket = createSocket();
    const onEnter = vi.fn();
    const cleanup = subscribeToCheckpointAlerts(socket, { eventId: 'event-a', onEnter });

    socket.emit('geofence:alert', { eventId: 'event-b', type: 'enter', staffName: 'Other' });
    socket.emit('geofence:alert', { eventId: 'event-a', type: 'enter', staffName: 'Ale' });
    socket.emit('geofence:alert', { eventId: 'event-a', type: 'enter', staffName: 'Sol' });
    expect(onEnter).toHaveBeenCalledTimes(2);
    expect(onEnter.mock.calls.map(([alert]) => alert.staffName)).toEqual(['Ale', 'Sol']);

    cleanup();
    expect(socket.off).toHaveBeenCalledWith('geofence:alert', expect.any(Function));
    socket.emit('geofence:alert', { eventId: 'event-a', type: 'enter', staffName: 'After unmount' });
    expect(onEnter).toHaveBeenCalledTimes(2);
  });

  it('does not invoke any map movement when the toast notification is delivered', () => {
    const socket = createSocket();
    const onEnter = vi.fn();
    const map = { fitBounds: vi.fn(), setView: vi.fn(), flyTo: vi.fn() };
    subscribeToCheckpointAlerts(socket, { eventId: 'event-a', onEnter });

    socket.emit('geofence:alert', { eventId: 'event-a', type: 'enter', staffName: 'Ale', checkpointName: 'Catedral' });
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(map.setView).not.toHaveBeenCalled();
    expect(map.flyTo).not.toHaveBeenCalled();
  });
});
