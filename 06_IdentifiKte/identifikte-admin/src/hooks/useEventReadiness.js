import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

export function useEventReadiness(eventId) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const generation = useRef(0);
  const controller = useRef(null);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    setLoading(true); setError(''); setResult(null);
    try {
      const response = await api.get(`/api/events/${eventId}/readiness`, { signal: current.signal });
      if (request === generation.current) setResult({ eventId, data: response.data.data });
    } catch (failure) {
      if (request === generation.current && !current.signal.aborted) setError(failure.response?.data?.error?.message || 'No se pudo verificar el evento. Reintentá la revisión.');
    } finally { if (request === generation.current) setLoading(false); }
  }, [eventId]);
  const stop = useCallback(() => { generation.current++; controller.current?.abort(); }, []);
  useEffect(() => {
    void reload();
    const refreshVisible = () => { if (document.visibilityState === 'visible') void reload(); };
    const timer = window.setInterval(refreshVisible, 60000);
    window.addEventListener('focus', refreshVisible);
    return () => { stop(); window.clearInterval(timer); window.removeEventListener('focus', refreshVisible); };
  }, [reload, stop]);
  return { data: result?.eventId === eventId ? result.data : null, error, loading, reload };
}
