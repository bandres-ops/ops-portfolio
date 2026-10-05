import { describe, expect, it, vi } from 'vitest';
import { buildAttentionItems, notifyIncidentUpdate, subscribeToOperationsRealtime } from '../operationsRealtime';

function createSocket() {
  const listeners = new Map();
  return {
    on: vi.fn((name, listener) => listeners.set(name, listener)),
    off: vi.fn((name, listener) => { if (listeners.get(name) === listener) listeners.delete(name); }),
    emit: (name, payload) => listeners.get(name)?.(payload),
  };
}

describe('event scoped live operations updates', () => {
  it('projects open incidents and automatic alerts into attention without duplicating incident alerts', () => {
    const items = buildAttentionItems([
      { id: 'i-1', status: 'OPEN', severity: 'CRITICAL', title: 'Emergencia', occurred_at: '2026-08-25T21:00:00Z' },
      { id: 'i-2', status: 'RESOLVED', title: 'Resuelto' },
    ], [
      { id: 'a-1', status: 'OPEN', sourceType: 'incident', title: 'Mirror de incidente' },
      { id: 'a-2', status: 'OPEN', sourceType: 'vehicle', severity: 'WARNING', title: 'Vehículo detenido', createdAt: '2026-08-25T21:01:00Z' },
    ]);
    expect(items.map(({ id }) => id)).toEqual(['alert:a-2', 'incident:i-1']);
  });

  it('refreshes incident projections and toasts only for the subscribed event', () => {
    const socket = createSocket();
    const onRefresh = vi.fn();
    const onIncident = vi.fn();
    subscribeToOperationsRealtime(socket, { eventId: 'event-a', onRefresh, onIncident });

    socket.emit('incident.updated', { eventId: 'event-b', type: 'created' });
    socket.emit('incident.updated', { eventId: 'event-a', type: 'created', title: 'Emergencia' });

    expect(onIncident).toHaveBeenCalledTimes(1);
    expect(onIncident).toHaveBeenCalledWith(expect.objectContaining({ title: 'Emergencia' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('shows a temporary incident toast with severity specific styling', () => {
    const toast = { error: vi.fn(), info: vi.fn() };
    expect(notifyIncidentUpdate({ type: 'created', title: 'Emergencia médica', severity: 'CRITICAL' }, toast)).toBe(true);
    expect(toast.error).toHaveBeenCalledWith('Incidente reportado: Emergencia médica', 6500);
    expect(notifyIncidentUpdate({ type: 'status_changed', title: 'Emergencia médica' }, toast)).toBe(false);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('uses the persisted crossing event as the single refresh for checkpoint activity', () => {
    const socket = createSocket();
    const onRefresh = vi.fn();
    const onIncident = vi.fn();
    const unsubscribe = subscribeToOperationsRealtime(socket, { eventId: 'event-a', onRefresh, onIncident });

    socket.emit('operational.event', { eventId: 'event-a', type: 'CHECKPOINT_REACHED' });
    expect(onRefresh).not.toHaveBeenCalled();
    socket.emit('operational.event', { eventId: 'event-a', type: 'ROUTE_ACTIVATED' });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    unsubscribe();
    socket.emit('operational.event', { eventId: 'event-a', type: 'ROUTE_ACTIVATED' });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('reloads the persistent projection after reconnect and cleans up each listener', () => {
    const socket = createSocket();
    const onRefresh = vi.fn();
    const unsubscribe = subscribeToOperationsRealtime(socket, { eventId: 'event-a', onRefresh });
    socket.emit('connect');
    expect(onRefresh).toHaveBeenCalledWith(null, 'connect');
    unsubscribe();
    expect(socket.off).toHaveBeenCalledTimes(5);
  });
});
