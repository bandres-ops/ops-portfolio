import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

export function useCommissionPayments(organizationId, superadmin) {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const controller = useRef(null);
  const base = superadmin ? '/api/superadmin/commission-payments' : '/api/organization/commission-payments';
  const params = useCallback(() => superadmin ? { organizationId } : {}, [organizationId, superadmin]);
  const reload = useCallback(async () => {
    const requestId = ++generation.current;
    controller.current?.abort(); controller.current = new AbortController();
    setLoading(true); setError('');
    try {
      const response = await api.get(base, { params: { ...params(), page }, signal: controller.current.signal });
      if (requestId === generation.current) setData(response.data.data);
    } catch (requestError) {
      if (requestId === generation.current && !controller.current?.signal.aborted) setError(requestError.response?.data?.error?.message || 'No se pudo cargar la cuenta de comisiones.');
    } finally { if (requestId === generation.current) setLoading(false); }
  }, [base, params, page]);
  const stopRequests = useCallback(() => { generation.current += 1; controller.current?.abort(); }, []);
  useEffect(() => { void reload(); return stopRequests; }, [reload, stopRequests]);
  const mutate = async (callback) => {
    setBusy(true); setError('');
    try { const result = await callback(); await reload(); return result; }
    catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudo guardar la operación. Reintentá sin crear otro pago.'); return null; }
    finally { setBusy(false); }
  };
  const create = (input) => mutate(async () => (await api.post(base, { ...input, organizationId })).data.data);
  const decide = (id, action, input) => mutate(async () => (await api.post(`${base}/${id}/${action}`, { ...input, organizationId })).data.data);
  const upload = (id, file) => mutate(async () => {
    const body = new FormData(); body.append('file', file);
    return (await api.post(`${base}/${id}/receipt`, body, { params: params() })).data.data;
  });
  const receipt = async (id) => (await api.get(`${base}/${id}/receipt`, { params: params() })).data.data.url;
  const history = async (id) => (await api.get(`${base}/${id}/history`, { params: params() })).data.data;
  return { data, page, setPage, loading, busy, error, reload, create, decide, upload, receipt, history };
}
