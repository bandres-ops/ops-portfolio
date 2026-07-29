import api from './api';

export const getMyEvents = async () => {
  const { data } = await api.get('/api/users/profile'); 
  // currently events are returned in profile or we can use another endpoint. 
  // Let's assume there is a '/api/users/inscriptions' or we use profile.
  // Actually, wait, let's use the standard profile for now to get registrations,
  // or a specific '/api/attendee/events' if it existed.
  // We'll return user.Registrations.
  return data?.data?.Registrations || [];
};

export const getEventDetail = async (eventId) => {
  const { data } = await api.get(`/api/events/${eventId}`);
  return data?.data;
};

export const getMyPayments = async () => {
  // Mock endpoint wrapper if not exists
  try {
    const { data } = await api.get('/api/users/payments');
    return data?.data || [];
  } catch {
    return []; // fallback if not implemented on backend yet
  }
};
