import { useState, useCallback, useRef } from 'react';

// Generates immediate optimistic UI updates while processing server-side in the background.
// Rollback is silent unless critical, never blocks UI flow.
export function useOptimisticAction(mutationFn) {
  const [isPending, setIsPending] = useState(false);
  const [optimisticState, setOptimisticState] = useState(null);
  const abortControllerRef = useRef(null);

  const execute = useCallback(async (actionData, immediateFallbackState, onRevert) => {
    setOptimisticState(immediateFallbackState);
    setIsPending(true);

    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      const result = await mutationFn(actionData, { signal: abortControllerRef.current.signal });
      setOptimisticState(result);
      return result;
    } catch (error) {
      if (error.name === 'AbortError') return;
      setOptimisticState(null);
      if (onRevert) onRevert(error);
      
      if (navigator.vibrate) navigator.vibrate([50, 100, 50]);
      
      throw error;
    } finally {
      setIsPending(false);
    }
  }, [mutationFn]);

  return { execute, optimisticState, isPending };
}
