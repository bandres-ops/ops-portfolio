import { useState, useCallback, useEffect } from 'react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const getErrorMessage = (err, fallback) =>
  err?.response?.data?.error?.message || fallback;

export function useEventDashboardData({ eventId, debouncedSearch, filterStatus }) {
  const toast = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState(null);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const [regRes, statsRes, eventRes] = await Promise.allSettled([
        api.get(`/api/events/${eventId}/registrations`, {
          params: { search: debouncedSearch, status: filterStatus || undefined },
        }),
        api.get(`/api/events/${eventId}/stats`),
        api.get(`/api/events/${eventId}/form-schema`),
      ]);

      if (regRes.status === 'fulfilled') {
        setRegistrations(regRes.value.data.data.registrations);
      } else {
        const message = getErrorMessage(regRes.reason, 'No pudimos cargar las inscripciones.');
        setRegistrations([]);
        setLoadError(message);
        toast.error(message);
      }

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data.data);
      } else {
        toast.error(getErrorMessage(statsRes.reason, 'No pudimos cargar las estadisticas del evento.'));
      }
      
      if (eventRes.status === 'fulfilled') {
        setEvent({ registration_form_schema: eventRes.value.data.data.registrationFormSchema });
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [eventId, debouncedSearch, filterStatus, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    registrations,
    setRegistrations,
    stats,
    event,
    loading,
    loadError,
    fetchData
  };
}
