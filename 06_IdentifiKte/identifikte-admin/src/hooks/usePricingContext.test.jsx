import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../services/api';
import { usePricingContext } from './usePricingContext';
vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));
describe('organization pricing context', () => {
  beforeEach(() => vi.resetAllMocks());
  it('loads the canonical route and preserves a real zero commission', async () => {
    api.get.mockResolvedValue({ data: { data: { feePercent: 0, planCode: 'custom' } } });
    const { result } = renderHook(() => usePricingContext({ eventId: 'event-a' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.feePercent).toBe(0);
    expect(api.get).toHaveBeenCalledWith('/api/organization/billing/pricing-context', { params: { eventId: 'event-a' } });
  });
  it('exposes failures and supports retry instead of silently hiding them', async () => {
    api.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: { feePercent: 8 } } });
    const { result } = renderHook(() => usePricingContext());
    await waitFor(() => expect(result.current.error).toContain('No pudimos'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.feePercent).toBe(8));
  });
  it('ignores a stale organization response after switching organizations', async () => {
    let resolveFirst;
    api.get.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; })).mockResolvedValueOnce({ data: { data: { feePercent: 5 } } });
    const { result, rerender } = renderHook(({ adminId }) => usePricingContext({ adminId }), { initialProps: { adminId: 'a' } });
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    rerender({ adminId: 'b' });
    await waitFor(() => expect(result.current.feePercent).toBe(5));
    await act(async () => resolveFirst({ data: { data: { feePercent: 99 } } }));
    expect(result.current.feePercent).toBe(5);
  });
});
