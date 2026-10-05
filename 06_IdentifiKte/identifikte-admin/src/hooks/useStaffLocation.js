import { useEffect, useRef, useState, useCallback } from 'react';
import api, { refreshAuthSession } from '../services/api';
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getAccessToken } from '../services/authTokenStore';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { enqueueLocation, removeLocation } from '../utils/locationQueue';
import { locationQueueKey, createLocationEnvelope, isValidLocationEnvelope } from '../utils/locationQueue';
import { postNativeLocationWithAuth } from '../services/locationTransport';
import { useAuth } from '../context/AuthContext';

// Importar el plugin nativo de segundo plano
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const PING_INTERVAL = 30000; // 30 segundos entre pings

export function useStaffLocation(eventId, isStaff) {
  const { user } = useAuth();
  const queueKey = locationQueueKey({ organizationId: user?.organizationId, userId: user?.id, eventId });
  const watchIdRef = useRef(null);
  const bgWatchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  
  const [locationStatus, setLocationStatus] = useState('off');
  const [locationError, setLocationError] = useState('');

  const postLocation = useCallback(async (ping) => {
    if (!Capacitor.isNativePlatform()) {
      return api.post(`/api/events/${eventId}/location`, ping);
    }

    return postNativeLocationWithAuth({
      post: (request) => CapacitorHttp.post(request),
      refresh: refreshAuthSession,
      getToken: getAccessToken,
      url: `${API_BASE_URL}/api/events/${eventId}/location`,
      ping,
    });
  }, [eventId]);

  const savePingOffline = useCallback(async (ping) => {
    try {
      if (!queueKey) return;
      const { value } = await Preferences.get({ key: queueKey });
      const pings = value ? JSON.parse(value) : [];
      const envelope = createLocationEnvelope({ organizationId: user.organizationId, userId: user.id, eventId, ping });
      await Preferences.set({ key: queueKey, value: JSON.stringify(enqueueLocation(pings, envelope)) });
    } catch {
      console.error('Mochila offline falló.');
    }
  }, [eventId, queueKey, user?.organizationId, user?.id]);

  const syncOfflinePings = useCallback(async () => {
    try {
      if (!queueKey) return;
      const { value } = await Preferences.get({ key: queueKey });
      if (!value) return;
      let pings = JSON.parse(value);
      if (pings.length === 0) return;
      for (const ping of [...pings].filter((item) => isValidLocationEnvelope(item) && item.eventId === String(eventId))) {
        try {
          const { latitude, longitude, accuracy, timestamp } = ping;
          await postLocation({ latitude, longitude, accuracy, timestamp });
          pings = removeLocation(pings, ping);
          await Preferences.set({ key: queueKey, value: JSON.stringify(pings) });
        } catch {
          break;
        }
      }
      if (pings.length === 0) await Preferences.remove({ key: queueKey });
    } catch {
      console.error('Fallo al sincronizar mochila offline.');
    }
  }, [postLocation, queueKey, eventId]);

  const sendPing = useCallback(async (latitude, longitude, accuracy) => {
    const now = Date.now();
    if (now - lastPingTimeRef.current < PING_INTERVAL) return;

    const payload = {
      latitude,
      longitude,
      accuracy,
      timestamp: new Date().toISOString(),
    };

    try {
      lastPingTimeRef.current = now;
      await syncOfflinePings();
      await postLocation(payload);
      setLocationStatus('success');
      setLocationError('');
    } catch (err) {
      const status = err?.status ?? err?.response?.status;
      if (status === 403) {
        setLocationStatus('error');
        setLocationError('La ubicación no está autorizada para este evento.');
        return;
      }
      console.warn('No se pudo enviar la ubicación; se conserva para reintento.');
      setLocationStatus(status === 401 ? 'error' : 'offline');
      setLocationError(status === 401
        ? 'La sesión requiere volver a iniciar sesión; ubicación guardada para reintento.'
        : 'Sin conexión: ubicación guardada para reintento.');
      await savePingOffline(payload);
    }
  }, [postLocation, syncOfflinePings, savePingOffline]);

  const startGPS = useCallback(async () => {
    if (!isStaff || !eventId) return;

    // Limpiar intentos anteriores
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (bgWatchIdRef.current !== null) {
      BackgroundGeolocation.removeWatcher({ id: bgWatchIdRef.current }).catch(() => {});
      bgWatchIdRef.current = null;
    }

    setLocationStatus('loading');
    setLocationError('');

    // Función de respaldo Web (usada en PCs, iOS web, o como fallback)
    const startWebGPS = () => {
      if (!navigator.geolocation) {
        setLocationStatus('error');
        setLocationError('GPS no soportado');
        return;
      }
      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          setLocationError('');
          sendPing(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
        },
        (error) => {
          setLocationStatus('error');
          setLocationError(error.message || 'Error GPS');
        },
        { enableHighAccuracy: true, timeout: 60000, maximumAge: 15000 }
      );
    };

    // Si estamos en entorno nativo (Android), intentar con el plugin de Foreground Service
    if (Capacitor.isNativePlatform()) {
      try {
        // Pedir permisos nativos usando Capacitor (Solo Primer Plano, por el Manifest)
        const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (perm.location !== 'granted') {
          setLocationStatus('error');
          setLocationError('Permiso denegado');
          return;
        }

        if (Capacitor.getPlatform() === 'android') {
          const notificationPermission = await LocalNotifications.checkPermissions();
          if (notificationPermission.display !== 'granted') {
            const requested = await LocalNotifications.requestPermissions();
            if (requested.display !== 'granted') {
              setLocationStatus('error');
              setLocationError('Necesitamos permitir la notificacion persistente para compartir ubicacion en segundo plano.');
              return;
            }
          }
        }

        // Iniciar el watcher de segundo plano con Foreground Service activo
        bgWatchIdRef.current = await BackgroundGeolocation.addWatcher(
          {
            backgroundMessage: 'Transmitiendo ubicación al coordinador del evento.',
            backgroundTitle: 'IDENTIFIKTE GPS Activo',
            requestPermissions: true, // Esto pide permiso extra si hace falta, pero el Manifest lo capó
            stale: false,
            distanceFilter: 5 // Solo emitir si se mueve 5 metros (ahorra MUCHA batería)
          },
          (location, error) => {
            if (error) {
              console.error('Error BackgroundGeolocation.');
              if (error.code === 'NOT_AUTHORIZED') {
                setLocationStatus('error');
                setLocationError('Permiso denegado por el usuario');
              } else {
                setLocationStatus('error');
                setLocationError(error.message || 'Error nativo');
              }
              return;
            }
            if (location) {
              setLocationError('');
              sendPing(location.latitude, location.longitude, location.accuracy);
            }
          }
        );

      } catch {
        // Si el plugin de Foreground falla (ej. GrapheneOS sin Play Services), hacemos fallback seguro al web
        console.warn('Fallo BackgroundGeolocation, cayendo a Web fallback.');
        startWebGPS();
      }
    } else {
      // Si estamos en Web
      startWebGPS();
    }
  }, [isStaff, eventId, sendPing]);

  useEffect(() => {
    const syncWhenOnline = () => { syncOfflinePings(); };
    window.addEventListener('online', syncWhenOnline);
    document.addEventListener('visibilitychange', syncWhenOnline);
    return () => {
      window.removeEventListener('online', syncWhenOnline);
      document.removeEventListener('visibilitychange', syncWhenOnline);
    };
  }, [syncOfflinePings]);

  // Cleanup al desmontar
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (bgWatchIdRef.current !== null && Capacitor.isNativePlatform()) {
        BackgroundGeolocation.removeWatcher({ id: bgWatchIdRef.current }).catch(() => {});
      }
    };
  }, []);

  return { locationStatus, locationError, startGPS };
}
