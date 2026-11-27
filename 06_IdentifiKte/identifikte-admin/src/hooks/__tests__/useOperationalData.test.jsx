import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOperationalLocations } from '../useOperationalLocations';
import { useOperationalCheckpoints } from '../useOperationalCheckpoints';
import api from '../../services/api';
import { createEventSocket } from '../../services/socket';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
vi.mock('../../services/socket', () => ({ createEventSocket: vi.fn() }));
vi.mock('../../utils/checkpointAlerts', () => ({
  subscribeToCheckpointAlerts: vi.fn(() => vi.fn()),
  handleCheckpointEntry: vi.fn(),
}));
const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };
const routes = [];
const staff = {
  staff_id: 'staff-1',
  full_name: 'Staff',
  latitude: null,
  longitude: null,
  timestamp: '2026-11-21T12:00:00Z',
};
let sockets;
const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
function useData({ eventId = 'event-1', embedded = false, checkpointsAllowed = true } = {}) {
  const checkpointData = useOperationalCheckpoints({
    eventId,
    checkpointsStatus: 'ready',
    checkpointsAllowed,
    canManageRoutes: true,
    canUpdateCheckpoints: true,
    routes,
    toast,
  });
  const locations = useOperationalLocations({
    eventId,
    embedded,
    vehiclesAllowed: true,
    canReadLocations: true,
    toast,
    ...checkpointData,
  });
  return { ...checkpointData, ...locations };
}
beforeEach(() => {
  sockets = [];
  vi.clearAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false }))
  );
  createEventSocket.mockImplementation(() => {
    const handlers = new Map();
    const socket = {
      handlers,
      on: vi.fn((name, fn) => handlers.set(name, fn)),
      off: vi.fn(),
      disconnect: vi.fn(),
    };
    sockets.push(socket);
    return socket;
  });
  api.get.mockImplementation(async (url, config) => {
    if (url.endsWith('/locations'))
      return { data: { data: { locations: config?.params?.history ? [] : [staff] } } };
    if (url.endsWith('/settings/checkpoints'))
      return {
        data: {
          data: { checkpoints: [{ id: 'checkpoint-1', name: 'Punto', attendanceControlId: 'control-1' }] },
        },
      };
    if (url.endsWith('/attendance-controls'))
      return { data: { data: { items: [{ id: 'control-1', present: 2, expected: 3 }] } } };
    return { data: { data: { items: [], points: [] } } };
  });
  api.patch.mockResolvedValue({});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('operational snapshot and socket lifecycles', () => {
  it('keeps checkpoint editing and attendance creation on the existing API contracts', async () => {
    api.post.mockResolvedValue({ data: { data: { control: { id: 'new-control', name: 'Nuevo' } } } });
    const { result } = renderHook(useData, { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const saved = vi.fn();
    await act(async () => {
      await result.current.submitCheckpoint(
        { name: ' Nuevo ', lat: '-34.6', lng: '-58.4', radius: '50', attendanceEnabled: true },
        saved
      );
    });
    expect(api.post).toHaveBeenCalledWith('/api/events/event-1/attendance-controls', {
      name: 'Nuevo',
      position: 1,
    });
    expect(api.patch).toHaveBeenCalledTimes(2);
    expect(api.patch).toHaveBeenLastCalledWith('/api/events/event-1/settings/checkpoints', {
      checkpoints: expect.arrayContaining([
        expect.objectContaining({
          name: 'Nuevo',
          lat: -34.6,
          lng: -58.4,
          radius: 50,
          attendanceControlId: 'new-control',
        }),
      ]),
    });
    expect(saved).toHaveBeenCalledOnce();
    expect(createEventSocket).toHaveBeenCalledOnce();
    expect(api.get.mock.calls.filter(([url]) => url.endsWith('/locations'))).toHaveLength(1);
  });

  it('rejects invalid checkpoint coordinates without persisting anything', async () => {
    const { result } = renderHook(useData, { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.submitCheckpoint({ name: 'Punto', lat: '200', lng: '2', radius: '50' });
    });
    expect(api.patch).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'Completá un nombre, coordenadas válidas y un radio mayor a cero.'
    );
  });

  it('loads once and does not reload or reconnect when editor or selection state changes', async () => {
    const { result, rerender, unmount } = renderHook(useData, { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.get).toHaveBeenCalledTimes(4);
    expect(result.current.checkpoints[0].attendanceSummary).toMatchObject({ present: 2, expected: 3 });
    const reload = result.current.fetchLocations;
    const checkpointLoader = result.current.loadCheckpointSnapshot;
    act(() => result.current.setEditor({ name: 'Editar punto' }));
    rerender({});
    await flush();
    expect(api.get).toHaveBeenCalledTimes(4);
    expect(result.current.fetchLocations).toBe(reload);
    expect(result.current.loadCheckpointSnapshot).toBe(checkpointLoader);
    expect(createEventSocket).toHaveBeenCalledTimes(1);
    unmount();
    expect(sockets[0].disconnect).toHaveBeenCalledOnce();
    expect(sockets[0].off).toHaveBeenCalledTimes(6);
  });

  it('keeps one socket while history changes and reads the current vehicle selection', async () => {
    const { result } = renderHook(useData, { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setHistoryEnabled(true));
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/api/events/event-1/locations', {
        params: { history: 'true', hours: 4 },
      })
    );
    await act(async () => {
      result.current.selectVehicle({ id: 'vehicle-1' });
    });
    act(() =>
      sockets[0].handlers.get('vehicle.position.updated')({
        eventId: 'event-1',
        vehicleId: 'vehicle-1',
        tracking: { position: { capturedAt: 'now', lat: 1, lng: 2 } },
      })
    );
    expect(result.current.vehicleTrail).toHaveLength(1);
    act(() =>
      sockets[0].handlers.get('staff:locations-update')({
        eventId: 'event-1',
        staffId: 'staff-1',
        latitude: 1,
        longitude: 2,
        timestamp: '2030-01-01',
      })
    );
    expect(result.current.routePoints).toHaveLength(1);
    expect(createEventSocket).toHaveBeenCalledTimes(1);
  });

  it('refreshes once per 30 second embedded interval and clears both timers on unmount', async () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(useData, { initialProps: { embedded: true } });
    await flush();
    expect(result.current.loading).toBe(false);
    expect(api.get).toHaveBeenCalledTimes(4);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(api.get).toHaveBeenCalledTimes(8);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(api.get).toHaveBeenCalledTimes(12);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores late snapshots from a previous event and closes only the previous socket', async () => {
    let completeOld;
    const normal = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) =>
      url === '/api/events/event-1/locations'
        ? new Promise((resolve) => {
            completeOld = resolve;
          })
        : normal(url, config)
    );
    const { result, rerender } = renderHook(useData, { initialProps: { eventId: 'event-1' } });
    rerender({ eventId: 'event-2' });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () =>
      completeOld({ data: { data: { locations: [{ ...staff, staff_id: 'old-event-staff' }] } } })
    );
    expect(result.current.locations.map((x) => x.staff_id)).toEqual(['staff-1']);
    expect(createEventSocket).toHaveBeenCalledTimes(2);
    expect(sockets[0].disconnect).toHaveBeenCalledOnce();
    expect(sockets[1].disconnect).not.toHaveBeenCalled();
  });

  it('keeps staff data usable when checkpoint loading fails and retries without a loop', async () => {
    const normal = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) =>
      url.endsWith('/settings/checkpoints')
        ? Promise.reject(new Error('checkpoint failure'))
        : normal(url, config)
    );
    const { result } = renderHook(useData, { initialProps: {} });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.locations).toHaveLength(1);
    expect(result.current.checkpointError).toBe('No pudimos cargar los checkpoints.');
    expect(api.get).toHaveBeenCalledTimes(4);
    await act(async () => {
      await result.current.fetchLocations(false);
    });
    expect(api.get).toHaveBeenCalledTimes(8);
  });
});
