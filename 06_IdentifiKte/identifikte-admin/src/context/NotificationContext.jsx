import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

const isStaff = (user) => user?.role === 'staff' && Boolean(user?.staffId || user?.id);

const mergeNotifications = (current, incoming) => {
  const byId = new Map(current.map((item) => [item.id, item]));
  incoming.filter((item) => item?.id).forEach((item) => {
    byId.set(item.id, { ...byId.get(item.id), ...item });
  });
  return [...byId.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const identityRef = useRef('');

  const enabled = isStaff(user);
  const identity = enabled ? `${user.id}:${user.organizationId || ''}` : '';

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const response = await api.get('/api/notifications', { params: { limit: 50 } });
      setItems((current) => mergeNotifications(current, response.data.data?.items || []));
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar las notificaciones.');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (identityRef.current !== identity) {
      identityRef.current = identity;
      setItems([]);
      setError('');
    }
    if (enabled) void reload();
  }, [enabled, identity, reload]);

  useEffect(() => {
    if (!enabled || !user?.eventId) return undefined;
    const socket = createEventSocket(user.eventId);
    const handleCreated = (notification) => setItems((current) => mergeNotifications(current, [notification]));
    socket.on('notification.created', handleCreated);
    return () => {
      socket.off('notification.created', handleCreated);
      socket.disconnect();
    };
  }, [enabled, user?.eventId]);

  const markRead = useCallback(async (id) => {
    try {
      const response = await api.patch(`/api/notifications/${id}/read`);
      const updated = response.data.data?.notification;
      if (updated) setItems((current) => mergeNotifications(current, [updated]));
      return updated;
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos marcar la notificación como leída.');
      throw requestError;
    }
  }, []);

  const value = useMemo(() => ({
    items,
    loading,
    error,
    unreadCount: items.filter((item) => !item.readAt).length,
    reload,
    markRead,
  }), [items, loading, error, reload, markRead]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications must be used within NotificationProvider');
  return context;
};
