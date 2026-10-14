import { useState, useCallback, useEffect } from 'react';
import { getMyEvents } from '../services/attendeeService';

export function useWalletTickets(retryCount) {
  const [loading, setLoading] = useState(true);
  const [allTickets, setAllTickets] = useState([]);
  const [fetchError, setFetchError] = useState(false);

  const fetchTickets = useCallback(async () => {
    setFetchError(false);
    try {
      const events = await getMyEvents();
      const formatted = events.map((entry) => {
        const event = entry.event || {};
        const t = { id: entry.registrationId, event_id: event.id, event_name: event.name, start_date: event.start, end_date: event.end,
          location: event.location, payment_status: entry.paymentStatus, checked_in: entry.registrationStatus === 'CHECKED_IN', registeredAt: entry.registeredAt };
        const isPast = new Date(t.end_date) < new Date();
        let _status;

        if (['rejected', 'cancelled', 'charged_back'].includes(t.payment_status)) {
          _status = 'cancelled';
        } else if (t.payment_status === 'refunded') {
          _status = 'refunded';
        } else if (t.payment_status === 'pending') {
          _status = 'pending';
        } else if (t.payment_status === 'paid' && t.checked_in) {
          _status = 'used';
        } else if (t.payment_status === 'paid' && isPast) {
          _status = 'past';
        } else if (t.payment_status === 'paid') {
          _status = 'upcoming';
        } else {
          _status = 'unknown';
        }

        return {
          ...t,
          _status,
          qr_payload: t.qr_payload,
          Event: {
            name: t.event_name,
            start_date: t.start_date,
            end_date: t.end_date,
            location: t.location
          }
        };
      });
      setAllTickets(formatted);
    } catch (err) {
      console.error('Error fetching tickets', err);
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [retryCount, fetchTickets]);

  return {
    loading,
    allTickets,
    fetchError,
    setAllTickets,
    refetch: fetchTickets
  };
}
