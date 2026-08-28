import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { createStaffSocket } from '../services/socket';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

const mergeNotifications = (current, incoming) => {
  const byId = new Map(current.map((item) => [item.id, item]));
  incoming.forEach((item) => byId.set(item.id, { ...byId.get(item.id), ...item }));
  return [...byId.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user || user.role !== 'staff') { setItems([]); setLoading(false); return; }
    setLoading(true);
    try {
      const response = await api.get('/api/notifications', { params: { limit: 100 } });
      setItems((current) => mergeNotifications(current, response.data.data?.items || []));
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar las notificaciones.');
    } finally { setLoading(false); }
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!user || user.role !== 'staff' || !user.eventId) return undefined;
    const socket = createStaffSocket(user.eventId);
    const handleCreated = (notification) => setItems((current) => mergeNotifications(current, [notification]));
    socket.on('notification.created', handleCreated);
    return () => { socket.off('notification.created', handleCreated); socket.disconnect(); };
  }, [user?.eventId, user?.role]);

  const markRead = useCallback(async (id) => {
    const response = await api.patch(`/api/notifications/${id}/read`);
    const updated = response.data.data?.notification;
    if (updated) setItems((current) => mergeNotifications(current, [updated]));
    return updated;
  }, []);

  const value = useMemo(() => ({ items, loading, error, unreadCount: items.filter((item) => !item.readAt).length, reload: load, markRead }), [items, loading, error, load, markRead]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => useContext(NotificationContext);
