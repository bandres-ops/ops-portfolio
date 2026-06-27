import { useState, useCallback } from 'react';

/**
 * Hook personalizado para manejar estados de carga y error en llamadas asíncronas.
 * Evita la repetición de `const [loading, setLoading] = useState(false)` y bloques try/catch/finally.
 */
export function useApi(apiFunc, initialLoading = false) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(initialLoading);
  const [error, setError] = useState(null);

  const execute = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiFunc(...args);
        setData(result);
        return { data: result, error: null };
      } catch (err) {
        const errorMessage = err?.response?.data?.error?.message || err.message || 'Ocurrió un error inesperado.';
        setError(errorMessage);
        return { data: null, error: errorMessage };
      } finally {
        setLoading(false);
      }
    },
    [apiFunc]
  );

  return { data, loading, error, execute, setError, setData };
}
