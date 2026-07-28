import { useEffect, useRef, useState, useCallback } from 'react';
import api from '../services/api';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';

// Importar el plugin nativo de segundo plano
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const PING_INTERVAL = 30000; // 30 segundos entre pings

export function useStaffLocation(eventId, isStaff) {
  const watchIdRef = useRef(null);
  const bgWatchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  
  const [locationStatus, setLocationStatus] = useState('off');
  const [locationError, setLocationError] = useState('');

  const savePingOffline = useCallback(async (ping) => {
    try {
      const { value } = await Preferences.get({ key: 'offline_pings' });
      const pings = value ? JSON.parse(value) : [];
      pings.push(ping);
      await Preferences.set({ key: 'offline_pings', value: JSON.stringify(pings) });
    } catch (e) {
      console.error('Mochila offline falló:', e);
    }
  }, []);

  const syncOfflinePings = useCallback(async () => {
    try {
      const { value } = await Preferences.get({ key: 'offline_pings' });
      if (!value) return;
      const pings = JSON.parse(value);
      if (pings.length === 0) return;
      for (const ping of pings) {
        await api.post(`/api/events/${eventId}/location`, ping);
      }
      await Preferences.remove({ key: 'offline_pings' });
    } catch (e) {
      console.error('Fallo al sincronizar mochila offline:', e);
    }
  }, [eventId]);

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
      await api.post(`/api/events/${eventId}/location`, payload);
    } catch (err) {
      console.error('Red caída. Guardando en mochila offline.', err);
      await savePingOffline(payload);
    }
  }, [eventId, syncOfflinePings, savePingOffline]);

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
          setLocationStatus('success');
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

        // Iniciar el watcher de segundo plano con Foreground Service activo
        bgWatchIdRef.current = await BackgroundGeolocation.addWatcher(
          {
            backgroundMessage: 'Transmitiendo ubicación al coordinador del evento.',
            backgroundTitle: 'IdentifiKte GPS Activo',
            requestPermissions: true, // Esto pide permiso extra si hace falta, pero el Manifest lo capó
            stale: false,
            distanceFilter: 5 // Solo emitir si se mueve 5 metros (ahorra MUCHA batería)
          },
          (location, error) => {
            if (error) {
              console.error('Error BackgroundGeolocation:', error);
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
              setLocationStatus('success');
              setLocationError('');
              sendPing(location.latitude, location.longitude, location.accuracy);
            }
          }
        );

      } catch (err) {
        // Si el plugin de Foreground falla (ej. GrapheneOS sin Play Services), hacemos fallback seguro al web
        console.warn('Fallo BackgroundGeolocation, cayendo a Web fallback:', err);
        startWebGPS();
      }
    } else {
      // Si estamos en Web
      startWebGPS();
    }
  }, [isStaff, eventId, sendPing]);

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
