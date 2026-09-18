import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';

/**
 * Hook reutilizable para la gestión de staff de un evento.
 * Encapsula fetch, creación, edición, activación y desactivación.
 */
export function useStaff(eventId) {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStaff = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/staff`);
      setStaffList(response.data.data.staff || []);
    } catch (err) {
      console.error('[useStaff] fetchStaff:', err);
      setError(
        err.response?.data?.error?.message ||
        'No se pudo cargar la lista de staff.'
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const createStaff = useCallback(async (payload) => {
    const response = await api.post(`/api/events/${eventId}/staff`, payload);
    await fetchStaff();
    return response.data;
  }, [eventId, fetchStaff]);

  const updateStaff = useCallback(async (staffId, payload) => {
    await api.patch(`/api/events/${eventId}/staff/${staffId}`, payload);
    await fetchStaff();
  }, [eventId, fetchStaff]);

  const deactivateStaff = useCallback(async (staffId) => {
    await api.delete(`/api/events/${eventId}/staff/${staffId}`);
    await fetchStaff();
  }, [eventId, fetchStaff]);

  const reactivateStaff = useCallback(async (staffId) => {
    await api.patch(`/api/events/${eventId}/staff/${staffId}`, { status: 'active' });
    await fetchStaff();
  }, [eventId, fetchStaff]);

  const resetStaffPassword = useCallback(async (staffId, newPassword) => {
    const response = await api.post(`/api/events/${eventId}/staff/${staffId}/reset-password`, { newPassword });
    return response.data;
  }, [eventId]);

  const deleteStaffPermanently = useCallback(async (staffId) => {
    await api.delete(`/api/events/${eventId}/staff/${staffId}/permanent`);
    await fetchStaff();
  }, [eventId, fetchStaff]);

  return {
    staffList,
    loading,
    error,
    fetchStaff,
    createStaff,
    updateStaff,
    deactivateStaff,
    reactivateStaff,
    resetStaffPassword,
    deleteStaffPermanently,
  };
}
