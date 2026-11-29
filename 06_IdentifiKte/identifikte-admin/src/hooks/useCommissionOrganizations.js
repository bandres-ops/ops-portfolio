import { useEffect, useState } from 'react';
import api from '../services/api';
export function useCommissionOrganizations(search, page) {
  const [result, setResult] = useState({ organizations: [], total: 0 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = window.setTimeout(async () => {
      try { const response = await api.get('/api/superadmin/organizations', { params: { search, page, limit: 25 }, signal: controller.signal });
        if (!controller.signal.aborted) {
          const data = response.data.data;
          setResult({ organizations: data.organizations || [], total: data.pagination?.total ?? data.total ?? 0 });
        }
      } catch { if (!controller.signal.aborted) setError('No se pudieron buscar las organizaciones.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [search, page]);
  return { ...result, error, loading };
}
