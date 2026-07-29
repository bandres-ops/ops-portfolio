import { useState, useCallback, useEffect } from 'react';
import api from '../services/api';

export function useCashlessVendors(eventId) {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchVendors = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/cashless/vendors`);
      setVendors(response.data.data?.vendors || []);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Error al cargar los comercios');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  const createVendor = async (data) => {
    const response = await api.post(`/api/events/${eventId}/cashless/vendors`, data);
    setVendors((prev) => [...prev, response.data.data.vendor]);
    return response.data.data.vendor;
  };

  const deleteVendor = async (vendorId) => {
    await api.delete(`/api/events/${eventId}/cashless/vendors/${vendorId}`);
    setVendors((prev) => prev.filter((v) => v.id !== vendorId));
  };

  return {
    vendors,
    loading,
    error,
    createVendor,
    deleteVendor,
    refetch: fetchVendors,
  };
}
