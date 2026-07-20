import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

export function useOrgBillingData() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [mpConnected, setMpConnected] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [subRes, plansRes, invRes, mpRes] = await Promise.all([
        api.get('/api/organization/billing/subscription'),
        api.get('/api/organization/billing/plans').catch(() => ({ data: { data: [] }})),
        api.get('/api/organization/billing/invoices'),
        api.get('/api/organization/billing/mercadopago/status').catch(() => ({ data: { data: { isConnected: false } } }))
      ]);

      setSubscription(subRes.data.data);
      setPlans(plansRes.data.data);
      setInvoices(invRes.data.data);
      setMpConnected(mpRes.data.data.isConnected);
    } catch (err) {
      console.error(err);
      setError('Error cargando la informaciA3n de facturaciA3n.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    subscription,
    plans,
    invoices,
    mpConnected,
    loading,
    error,
    reload: loadData
  };
}
