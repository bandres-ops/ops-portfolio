import { useState, useCallback, useRef } from 'react';

// Generates immediate optimistic UI updates while processing server-side in the background.
// Rollback is silent unless critical, never blocks UI flow.
export function useOptimisticAction(mutationFn) {
  const [isPending, setIsPending] = useState(false);
  const [optimisticState, setOptimisticState] = useState(null);
  const abortControllerRef = useRef(null);

  const execute = useCallback(async (actionData, immediateFallbackState, onRevert) => {
    // 1. Immediate optimistic update (perceptual latency <120ms)
    setOptimisticState(immediateFallbackState);
    setIsPending(true);

    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      // 2. Server mutation (background)
      const result = await mutationFn(actionData, { signal: abortControllerRef.current.signal });
      setOptimisticState(result); // Align with real state safely
      return result;
    } catch (error) {
      if (error.name === 'AbortError') return;
      // 3. Rollback (silent recovery)
      setOptimisticState(null);
      if (onRevert) onRevert(error);
      
      // Haptic feedback for error fallback (Web API)
      if (navigator.vibrate) navigator.vibrate([50, 100, 50]);
      
      throw error;
    } finally {
      setIsPending(false);
    }
  }, [mutationFn]);

  return { execute, optimisticState, isPending };
}
