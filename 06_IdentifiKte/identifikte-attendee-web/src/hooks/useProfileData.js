import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { getMyEvents } from '../services/attendeeService';

export function useProfileData(activeSection) {
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [fullName, setFullName] = useState('');
  const [sessions, setSessions] = useState([]);
  const [history, setHistory] = useState({ activeTickets: [], upcomingEvents: [], pastEvents: [], allPurchases: [] });

  const fetchSectionData = useCallback(async (section) => {
    setLoading(true);
    try {
      if (section === 'personal' || section === 'preferences') {
        const { data } = await api.get('/api/attendee/profile/me');
        setProfileData(data.data);
        setFullName(data.data.fullName);
      } else if (section === 'security') {
        const { data } = await api.get('/api/attendee/auth/sessions');
        setSessions(data.data.sessions);
      } else if (section === 'history') {
        const events = await getMyEvents();
        setHistory({ allPurchases: events.map((entry) => ({
          id: entry.registrationId,
          event_id: entry.event?.id,
          event_name: entry.event?.name,
          start_date: entry.event?.start,
          end_date: entry.event?.end,
          location: entry.event?.location,
          payment_status: entry.paymentStatus,
          checked_in: entry.registrationStatus === 'CHECKED_IN',
          created_at: entry.registeredAt,
          ticket_price: 0,
          ticket_type: '',
        })) });
      }
    } catch (err) {
      console.error('Error fetching section data', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection !== 'menu') {
      fetchSectionData(activeSection);
    }
  }, [activeSection, fetchSectionData]);

  return {
    loading,
    profileData,
    fullName,
    setFullName,
    sessions,
    history,
    refetch: fetchSectionData
  };
}
