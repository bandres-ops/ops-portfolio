import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useOperationalSelection } from '../useOperationalSelection';

const staff = { staff_id: 'staff-1', latitude: -34.6, longitude: -58.4 };
const checkpoint = { id: 'checkpoint-1', lat: -34.5, lng: -58.3, radius: 50 };
let options;
beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  options = {
    eventId: 'event-1',
    mapInstanceRef: { current: { flyTo: vi.fn() } },
    markViewportControlled: vi.fn(),
    selectedSearchLocation: null,
    clearSearchLocation: vi.fn(),
    searchParams: new URLSearchParams(),
    setSearchParams: vi.fn(),
    checkpointsAllowed: true,
    canUpdateCheckpoints: true,
    editor: null,
    setEditor: vi.fn(),
    viewLocations: [staff],
    checkpoints: [checkpoint],
    staffCommand: null,
    setHistoryEnabled: vi.fn(),
  };
});
describe('operational selection effects', () => {
  it('focuses each URL request once across refreshed arrays and keeps focus callbacks stable', () => {
    options.searchParams = new URLSearchParams('staff=staff-1&checkpoint=checkpoint-1');
    const { result, rerender } = renderHook(useOperationalSelection, { initialProps: options });
    const focus = result.current.focusStaff;
    expect(options.mapInstanceRef.current.flyTo).toHaveBeenCalledTimes(2);
    rerender({ ...options, viewLocations: [{ ...staff }], checkpoints: [{ ...checkpoint }] });
    expect(options.mapInstanceRef.current.flyTo).toHaveBeenCalledTimes(2);
    expect(result.current.focusStaff).toBe(focus);
  });
  it('allows another explicit staff command without repeating it on socket updates', () => {
    const first = { ...options, staffCommand: { staffId: 'staff-1', commandId: 1, history: true } };
    const { rerender } = renderHook(useOperationalSelection, { initialProps: first });
    expect(options.setHistoryEnabled).toHaveBeenCalledOnce();
    rerender({ ...first, viewLocations: [{ ...staff }] });
    expect(options.mapInstanceRef.current.flyTo).toHaveBeenCalledOnce();
    rerender({ ...first, staffCommand: { ...first.staffCommand, commandId: 2 } });
    expect(options.mapInstanceRef.current.flyTo).toHaveBeenCalledTimes(2);
  });
  it('consumes creation from the URL using the selected search coordinates', () => {
    options.searchParams = new URLSearchParams('action=create-checkpoint');
    options.selectedSearchLocation = { lat: -34.7, lng: -58.5 };
    const { result, rerender } = renderHook(useOperationalSelection, { initialProps: options });
    expect(options.setEditor).toHaveBeenCalledWith(expect.objectContaining({ lat: -34.7, lng: -58.5 }));
    expect(result.current.locationSelectionMode).toBe(false);
    expect(options.setSearchParams).toHaveBeenCalledOnce();
    const consumed = options.setSearchParams.mock.calls[0][0](options.searchParams);
    expect(consumed.has('action')).toBe(false);
    rerender({ ...options, searchParams: consumed });
    expect(options.setEditor).toHaveBeenCalledOnce();
  });
  it('restores the draft when choosing a new checkpoint location is cancelled', () => {
    options.editor = { id: 'checkpoint-1', name: 'Punto', lat: '1', lng: '2', radius: '60' };
    const { result } = renderHook(useOperationalSelection, { initialProps: options });
    act(() => result.current.changeCheckpointLocation());
    expect(result.current.locationSelectionMode).toBe(true);
    act(() => result.current.cancelLocationSelection());
    expect(result.current.locationSelectionMode).toBe(false);
    expect(options.setEditor).toHaveBeenLastCalledWith(options.editor);
  });
});
