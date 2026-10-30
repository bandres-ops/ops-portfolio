import { useEffect, useState } from 'react';
import api from '../services/api';
import { validCommission } from '../utils/eventPricingEstimate';

export function usePricingContext({ enabled = true, eventId, adminId } = {}) {
  const scopeKey = `${enabled}:${eventId || ''}:${adminId || ''}`;
  const [state, setState] = useState({ feePercent: null, tariffCatalog: null, planCode: null, loading: false, error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setState({ scopeKey, feePercent: null, tariffCatalog: null, planCode: null, loading: true, error: '' });
    Promise.resolve().then(() => api.get('/api/organization/billing/pricing-context', {
      params: { ...(eventId ? { eventId } : {}), ...(adminId ? { adminId } : {}) },
    })).then(({ data }) => {
      if (!live) return;
      const context = data?.data || {};
      setState({ scopeKey, feePercent: validCommission(context.feePercent) ? Number(context.feePercent) : null,
        tariffCatalog: context.tariffCatalog || null, planCode: context.planCode || null, loading: false,
        error: validCommission(context.feePercent) ? '' : 'La comisión de este plan está pendiente de configurar.' });
    }).catch(() => {
      if (live) setState({ scopeKey, feePercent: null, tariffCatalog: null, planCode: null, loading: false,
        error: 'No pudimos cargar la comisión de la organización. Reintentá para completar el resumen.' });
    });
    return () => { live = false; };
  }, [enabled, eventId, adminId, attempt, scopeKey]);
  const current = state.scopeKey === scopeKey ? state : { feePercent: null, tariffCatalog: null, planCode: null, loading: enabled, error: '' };
  return { ...current, retry: () => setAttempt((value) => value + 1) };
}
