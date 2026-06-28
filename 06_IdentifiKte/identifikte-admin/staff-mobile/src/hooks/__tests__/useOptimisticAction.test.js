import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useOptimisticAction } from '../useOptimisticAction';

describe('useOptimisticAction', () => {
  it('should set optimistic state immediately and resolve to final state on success', async () => {
    const mockMutation = vi.fn().mockResolvedValue('final-state');
    const { result } = renderHook(() => useOptimisticAction(mockMutation));

    expect(result.current.isPending).toBe(false);
    expect(result.current.optimisticState).toBe(null);

    let executePromise;
    act(() => {
      executePromise = result.current.execute('action-data', 'optimistic-state');
    });

    // Check immediate optimistic state
    expect(result.current.isPending).toBe(true);
    expect(result.current.optimisticState).toBe('optimistic-state');
    expect(mockMutation).toHaveBeenCalledWith('action-data', expect.any(Object));

    // Wait for mutation to finish
    await act(async () => {
      await executePromise;
    });

    // Check final state
    expect(result.current.isPending).toBe(false);
    expect(result.current.optimisticState).toBe('final-state');
  });

  it('should revert state on failure and call onRevert', async () => {
    const mockError = new Error('Mutation failed');
    const mockMutation = vi.fn().mockRejectedValue(mockError);
    const mockOnRevert = vi.fn();
    
    // Mock navigator.vibrate
    global.navigator = { vibrate: vi.fn() };

    const { result } = renderHook(() => useOptimisticAction(mockMutation));

    let executePromise;
    act(() => {
      executePromise = result.current.execute('action-data', 'optimistic-state', mockOnRevert);
    });

    expect(result.current.optimisticState).toBe('optimistic-state');

    await act(async () => {
      try {
        await executePromise;
      } catch (e) {
        // Expected error
      }
    });

    expect(result.current.isPending).toBe(false);
    expect(result.current.optimisticState).toBe(null);
    expect(mockOnRevert).toHaveBeenCalledWith(mockError);
    expect(global.navigator.vibrate).toHaveBeenCalledWith([50, 100, 50]);
  });
});
