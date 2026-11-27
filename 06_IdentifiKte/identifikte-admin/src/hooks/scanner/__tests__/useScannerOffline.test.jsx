import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useScannerOffline } from '../useScannerOffline';
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  pending: vi.fn(),
  settle: vi.fn(),
  status: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('../../../services/api', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('../../../services/offlineScannerStore', () => ({
  isOfflineScannerSupported: () => true,
  getPendingOfflineScans: mocks.pending,
  settleOfflineScan: mocks.settle,
  getOfflineScannerStatus: mocks.status,
  replaceOfflineScannerCache: mocks.replace,
}));
const owner = { id: 'staff-a', organizationId: 'org-a' };
const scope = { userId: 'staff-a', organizationId: 'org-a', eventId: 'event-1' };
const receipt = { id: 'original-uuid', code: 'original-code', scanned_at: '2026-11-20T12:00:00.000Z' };
const accepted = {
  status: 200,
  data: { success: true, data: { status: 'valid', registration: { id: 'registration-1' } } },
};
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  mocks.status.mockResolvedValue({ supported: true, pending: 1 });
  mocks.get.mockResolvedValue({ data: { data: { records: [], nextOffset: null } } });
  mocks.replace.mockResolvedValue({ supported: true, pending: 0 });
  mocks.pending.mockResolvedValue([receipt]);
  mocks.settle.mockResolvedValue();
  mocks.post.mockResolvedValue(accepted);
});
afterEach(() => vi.restoreAllMocks());
describe('scanner offline lifecycle', () => {
  it.each(['success', 'duplicate', 'terminal'])(
    'settles %s using the persisted idempotency fields',
    async (outcome) => {
      if (outcome === 'duplicate')
        mocks.post.mockResolvedValue({
          ...accepted,
          data: { success: true, data: { status: 'already_used' } },
        });
      if (outcome === 'terminal')
        mocks.post.mockRejectedValue({
          response: { status: 400, data: { success: false, error: { code: 'INVALID_QR_PAYLOAD' } } },
        });
      const view = renderHook(() => useScannerOffline({ user: owner, eventId: 'event-1' }));
      await waitFor(() => expect(mocks.settle).toHaveBeenCalled());
      expect(mocks.post).toHaveBeenCalledWith('/api/events/event-1/scanner/scan', {
        code: receipt.code,
        clientScanId: receipt.id,
        offlineScannedAt: receipt.scanned_at,
      });
      expect(mocks.settle.mock.calls[0].slice(0, 3)).toEqual([
        scope,
        receipt.id,
        outcome === 'success' ? 'synced' : 'conflict',
      ]);
      view.unmount();
    }
  );
  it.each(['500', 'network'])('retains %s and reuses the same operation on restart', async (kind) => {
    mocks.post.mockRejectedValueOnce(kind === '500' ? { response: { status: 500 } } : new Error('network'));
    const first = renderHook(() => useScannerOffline({ user: owner, eventId: 'event-1' }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(1));
    expect(mocks.settle).not.toHaveBeenCalled();
    first.unmount();
    const second = renderHook(() => useScannerOffline({ user: owner, eventId: 'event-1' }));
    await waitFor(() => expect(mocks.settle).toHaveBeenCalledTimes(1));
    expect(mocks.post.mock.calls[1]).toEqual(mocks.post.mock.calls[0]);
    second.unmount();
  });
  it('stops the old owner after a user change, retaining its unprocessed receipts', async () => {
    let finish;
    const oldQueue = [receipt, { ...receipt, id: 'second-old', code: 'second' }];
    mocks.pending.mockImplementation((s) => Promise.resolve(s.userId === 'staff-a' ? oldQueue : []));
    mocks.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const view = renderHook(({ user }) => useScannerOffline({ user, eventId: 'event-1' }), {
      initialProps: { user: owner },
    });
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    view.rerender({ user: { id: 'staff-b', organizationId: 'org-a' } });
    await waitFor(() => expect(mocks.pending).toHaveBeenCalledWith({ ...scope, userId: 'staff-b' }));
    await act(async () => finish(accepted));
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(mocks.settle).toHaveBeenCalledWith(scope, receipt.id, 'synced', null);
    expect(mocks.replace.mock.calls.every(([s]) => s.userId === 'staff-b')).toBe(true);
    view.unmount();
  });
  it('does not download an old owner cache after an outstanding response completes', async () => {
    let finish;
    mocks.pending.mockResolvedValue([]);
    mocks.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const view = renderHook(({ user }) => useScannerOffline({ user, eventId: 'event-1' }), {
      initialProps: { user: owner },
    });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));
    view.rerender({ user: { id: 'staff-b', organizationId: 'org-a' } });
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(1));
    await act(async () => finish({ data: { data: { records: [{ code: 'old-owner' }], nextOffset: null } } }));
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace.mock.calls[0][0].userId).toBe('staff-b');
    view.unmount();
  });
});
