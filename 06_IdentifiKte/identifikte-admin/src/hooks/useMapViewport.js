import { useCallback, useEffect, useRef } from 'react';

const USER_ZOOM_KEYS = new Set(['+', '-', '=', '_', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);

export function claimNavigationRequest(lastRequestRef, requestKey) {
  if (lastRequestRef.current === requestKey) return false;
  lastRequestRef.current = requestKey;
  return true;
}

export function watchUserMapInteraction(map, onUserInteraction) {
  const container = map?.getContainer?.();
  if (!container) return () => {};

  const onTouchStart = (event) => {
    if (event.touches?.length > 1) onUserInteraction();
  };
  const onControlClick = (event) => {
    if (event.target?.closest?.('.leaflet-control-zoom a')) onUserInteraction();
  };
  const onKeyDown = (event) => {
    if (USER_ZOOM_KEYS.has(event.key)) onUserInteraction();
  };

  map.on('dragstart', onUserInteraction);
  container.addEventListener('wheel', onUserInteraction, { capture: true, passive: true });
  container.addEventListener('dblclick', onUserInteraction, true);
  container.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  container.addEventListener('click', onControlClick, true);
  container.addEventListener('keydown', onKeyDown, true);

  return () => {
    map.off('dragstart', onUserInteraction);
    container.removeEventListener('wheel', onUserInteraction, true);
    container.removeEventListener('dblclick', onUserInteraction, true);
    container.removeEventListener('touchstart', onTouchStart, true);
    container.removeEventListener('click', onControlClick, true);
    container.removeEventListener('keydown', onKeyDown, true);
  };
}

export function useMapViewport(eventId) {
  const initialViewportHandledRef = useRef(false);

  useEffect(() => {
    initialViewportHandledRef.current = false;
  }, [eventId]);

  const markViewportControlled = useCallback(() => {
    initialViewportHandledRef.current = true;
  }, []);

  const applyInitialViewport = useCallback((applyViewport) => {
    if (initialViewportHandledRef.current) return false;
    applyViewport();
    initialViewportHandledRef.current = true;
    return true;
  }, []);

  return { applyInitialViewport, markViewportControlled };
}
