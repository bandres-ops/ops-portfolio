import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createStaffSocket } from '../services/socket';
import api from '../services/api';
import { useAuth } from './AuthContext';

const LocationContext = createContext(null);
const LOCATION_INTERVAL_MS = 45_000;

export function LocationProvider({ children }) {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const intervalRef = useRef(null);
  const presenceIntervalRef = useRef(null);
  const enabledRef = useRef(true);
  const wakeLockRef = useRef(null);

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
        }
        wakeLockRef.current = await navigator.wakeLock.request('screen');
        wakeLockRef.current.addEventListener('release', () => {
          wakeLockRef.current = null;
        });
      } catch (err) {
        console.warn('Wake Lock request failed:', err);
      }
    }
  };

  const releaseWakeLock = async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      } catch (err) {
        console.warn('Wake Lock release failed:', err);
      }
    }
  };

  const [connected, setConnected] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [lastLocation, setLastLocation] = useState(null);
  const [lastSentAt, setLastSentAt] = useState(null);

  const clearTimer = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const clearPresenceTimer = () => {
    if (presenceIntervalRef.current) {
      window.clearInterval(presenceIntervalRef.current);
      presenceIntervalRef.current = null;
    }
  };

  const stopSocket = () => {
    clearTimer();
    clearPresenceTimer();
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setConnected(false);
    releaseWakeLock();
  };

  const sendPresenceHeartbeat = async () => {
    if (!enabledRef.current || !user?.eventId) return false;
    try {
      await api.post(`/api/events/${user.eventId}/presence/heartbeat`, {});
      setStatus('online');
      setError('');
      return true;
    } catch {
      return false;
    }
  };

  const sendLocation = async () => {
    const socket = socketRef.current;
    if (!socket || !socket.connected || !enabledRef.current) {
      return { success: false, error: 'NOT_READY' };
    }

    if (!navigator.geolocation) {
      const nextError = 'Este dispositivo no tiene GPS disponible.';
      setError(nextError);
      setStatus('error');
      return { success: false, error: 'GEOLOCATION_UNAVAILABLE' };
    }

    setStatus('sending');

    const coords = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: new Date(position.timestamp || Date.now()).toISOString(),
          });
        },
        (geoError) => reject(geoError),
        {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 15_000,
        }
      );
    }).catch((geoError) => {
      const message =
        geoError?.code === 1
          ? 'Permiso de ubicacion denegado.'
          : 'No pudimos obtener la ubicacion del dispositivo.';
      setError(message);
      setStatus('error');
      return null;
    });

    if (!coords) {
      return { success: false, error: 'GEOLOCATION_FAILED' };
    }

    setError('');
    setLastLocation(coords);

    const ack = await new Promise((resolve) => {
      socket.emit('staff:update-location', {
        eventId: user?.eventId,
        ...coords,
      }, (response) => resolve(response || { success: false, error: 'NO_ACK' }));
    });

    if (ack?.success) {
      setLastSentAt(new Date().toISOString());
      setStatus('online');
      return { success: true, coords };
    }

    const nextError = ack?.error === 'FORBIDDEN'
      ? 'No tenes permisos para reportar ubicacion.'
      : 'No pudimos enviar la ubicacion.';
    setError(nextError);
    setStatus('error');
    return { success: false, error: ack?.error || 'SEND_FAILED' };
  };

  useEffect(() => {
    stopSocket();
    setError('');
    setStatus('idle');
    setSharing(false);
    setLastLocation(null);
    setLastSentAt(null);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && enabledRef.current) {
        sendLocation();
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!user || user.role !== 'staff' || !user.eventId) {
      return undefined;
    }

    const socket = createStaffSocket(user.eventId);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setStatus('connecting');
      setSharing(true);
      enabledRef.current = true;
      clearTimer();
      clearPresenceTimer();
      sendPresenceHeartbeat();
      presenceIntervalRef.current = window.setInterval(sendPresenceHeartbeat, LOCATION_INTERVAL_MS);
      intervalRef.current = window.setInterval(() => {
        sendLocation();
      }, LOCATION_INTERVAL_MS);
      sendLocation();
    });

    socket.on('disconnect', () => {
      setConnected(false);
      setSharing(false);
      setStatus('idle');
      clearTimer();
      clearPresenceTimer();
    });

    socket.on('connect_error', () => {
      setStatus('error');
      setError('No pudimos conectar con el servidor de ubicacion.');
    });

    return () => {
      clearTimer();
      clearPresenceTimer();
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.disconnect();
      socketRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.eventId, user?.role]);

  const value = useMemo(() => ({
    connected,
    sharing,
    status,
    error,
    lastLocation,
    lastSentAt,
    enableSharing: () => {
      enabledRef.current = true;
      setSharing(true);
      requestWakeLock();
      if (connected) {
        sendLocation();
        sendPresenceHeartbeat();
        clearTimer();
        clearPresenceTimer();
        intervalRef.current = window.setInterval(() => {
          sendLocation();
        }, LOCATION_INTERVAL_MS);
        presenceIntervalRef.current = window.setInterval(sendPresenceHeartbeat, LOCATION_INTERVAL_MS);
      }
    },
    disableSharing: () => {
      enabledRef.current = false;
      setSharing(false);
      clearTimer();
      clearPresenceTimer();
      setStatus('idle');
      releaseWakeLock();
    },
    sendLocation,
    reconnect: () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        setTimeout(() => {
          if (socketRef.current) socketRef.current.connect();
        }, 500);
      }
    }
  }), [connected, sharing, status, error, lastLocation, lastSentAt]);

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export const useLocationReporter = () => useContext(LocationContext);
