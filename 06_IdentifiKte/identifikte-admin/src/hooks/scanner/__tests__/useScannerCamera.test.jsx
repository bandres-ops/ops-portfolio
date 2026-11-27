import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useScannerCameraState } from '../useScannerCameraState';
import { useScannerCamera } from '../useScannerCamera';
const decode = vi.hoisted(() => vi.fn());
vi.mock('@zxing/library', () => ({
  BrowserQRCodeReader: class {
    decode = decode;
  },
}));
vi.mock('../../../utils/scannerPreferences', () => ({
  getScannerPreferences: () => ({ facingMode: 'environment' }),
  saveScannerPreferences: vi.fn(),
}));
let track, stream, getUserMedia;
beforeEach(() => {
  track = {
    stop: vi.fn(),
    getCapabilities: () => ({ torch: true }),
    applyConstraints: vi.fn().mockResolvedValue(),
  };
  stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  getUserMedia = vi.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});
function useHarness({ submitCode, showOverlay }) {
  const state = useScannerCameraState({ eventId: 'event-1' });
  return {
    ...state,
    ...useScannerCamera({
      ...state,
      eventId: 'event-1',
      navigator,
      showOverlay,
      submitCode,
      processingRef: { current: false },
      overlayState: null,
      scannerMode: 'entry',
      kitEmailCode: '',
    }),
  };
}
describe('scanner camera separation', () => {
  it('does not restart the camera when submission changes and stops tracks on unmount', async () => {
    const showOverlay = vi.fn();
    const view = renderHook(useHarness, { initialProps: { submitCode: vi.fn(), showOverlay } });
    await waitFor(() => expect(view.result.current.cameraStatus).toBe('active'));
    view.rerender({ submitCode: vi.fn(), showOverlay });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });
  it('keeps camera switching and torch independent of synchronization', async () => {
    const view = renderHook(useHarness, { initialProps: { submitCode: vi.fn(), showOverlay: vi.fn() } });
    await waitFor(() => expect(view.result.current.torchSupported).toBe(true));
    await act(() => view.result.current.toggleTorch());
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    await act(() => view.result.current.toggleCamera());
    expect(getUserMedia.mock.calls[1][0].video.facingMode).toBe('user');
    view.unmount();
  });
  it('stops a camera stream acquired after the session has unmounted', async () => {
    let finish;
    getUserMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const view = renderHook(useHarness, { initialProps: { submitCode: vi.fn(), showOverlay: vi.fn() } });
    view.unmount();
    await act(async () => finish(stream));
    expect(track.stop).toHaveBeenCalledTimes(1);
  });
});
