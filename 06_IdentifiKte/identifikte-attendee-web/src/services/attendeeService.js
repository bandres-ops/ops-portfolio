import api from './api';

export const getMyOrganizations = async () => {
  const { data } = await api.get('/api/attendee/organizations');
  return data?.data?.organizations || [];
};

export const getMyEvents = async () => {
  const { data } = await api.get('/api/attendee/events');
  return data?.data?.events || [];
};

export const getDiscoverableEvents = async ({ page = 1, limit = 12, search = '' } = {}) => {
  const { data } = await api.get('/api/public/events', { params: { page, limit, search } });
  return data?.data || { events: [], pagination: { page, limit, total: 0, pages: 0, hasMore: false } };
};

export const getEventDetail = async (registrationId) => {
  const { data } = await api.get(`/api/attendee/events/${encodeURIComponent(registrationId)}`);
  const detail = data?.data;
  if (!detail) return null;
  return { ...detail.event, startDate: detail.event.start, endDate: detail.event.end, registration: detail.registration,
    publicPageSlug: detail.event.publicPageSlug };
};

export const getPublicEventPage = async (slug) => {
  const { data } = await api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`);
  return data?.data;
};

export const getMyCards = async () => {
  const { data } = await api.get('/api/attendee/cards');
  return data?.data?.cards || [];
};

export const requestIdentityLink = async () => {
  const { data } = await api.post('/api/attendee/identity-links/request');
  return data?.data;
};

export const confirmIdentityLink = async (token) => {
  const { data } = await api.post('/api/attendee/identity-links/confirm', { token });
  return data?.data;
};
