import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';

// Registrar plugin de Capacitor (solo funciona en nativo)
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const PING_INTERVAL = 30000; // 30 seconds

export function useStaffLocation(eventId, isStaff) {
  const watchIdRef = useRef(null);
  const watcherIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  const [locationStatus, setLocationStatus] = useState('off'); // 'off', 'loading', 'success', 'error'
  const [locationError, setLocationError] = useState('');

  // Quitamos el useEffect para que no arranque solo.

    const savePingOffline = async (ping) => {
      try {
        const { value } = await Preferences.get({ key: 'offline_pings' });
        const pings = value ? JSON.parse(value) : [];
        pings.push(ping);
        await Preferences.set({ key: 'offline_pings', value: JSON.stringify(pings) });
      } catch (e) {
        console.error('Mochila offline falló:', e);
      }
    };

    const syncOfflinePings = async () => {
      try {
        const { value } = await Preferences.get({ key: 'offline_pings' });
        if (value) {
          const pings = JSON.parse(value);
          if (pings.length > 0) {
            console.log(`Sincronizando mochila offline: ${pings.length} waypoints...`);
            for (const ping of pings) {
              await api.post(`/api/events/${eventId}/location`, ping);
            }
            await Preferences.remove({ key: 'offline_pings' });
            console.log('Mochila sincronizada y vaciada exitosamente.');
          }
        }
      } catch (e) {
        console.error('Fallo al sincronizar mochila offline:', e);
      }
    };

    const sendLocationPing = async (position) => {
      setLocationStatus('success');
      setLocationError('');
      
      const now = Date.now();
      if (now - lastPingTimeRef.current < PING_INTERVAL) {
        return;
      }

      // El formato de coordenadas varía ligeramente entre el plugin nativo y web
      const latitude = position.latitude ?? position.coords?.latitude;
      const longitude = position.longitude ?? position.coords?.longitude;
      const accuracy = position.accuracy ?? position.coords?.accuracy;
      const timestamp = position.time ? new Date(position.time).toISOString() : new Date(position.timestamp).toISOString();
      const payload = { latitude, longitude, accuracy, timestamp };
      
      try {
        lastPingTimeRef.current = now;
        
        // 1. Intentar sincronizar datos anteriores perdidos
        await syncOfflinePings();

        // 2. Enviar el ping actual
        await api.post(`/api/events/${eventId}/location`, payload);
      } catch (err) {
        console.error('Red caída o error del servidor. Guardando en mochila offline.', err);
        await savePingOffline(payload);
      }
    };

    const handleLocationError = (error) => {
      setLocationStatus('error');
      setLocationError('Error de GPS: ' + (error.message || error.code));
    };

    const startGPS = async () => {
      if (!isStaff || !eventId) return;
      setLocationStatus('loading');
      
      const startWebWatching = () => {
        if (!navigator.geolocation) {
          setLocationStatus('error');
          setLocationError('El navegador no soporta geolocalización');
          return;
        }

        watchIdRef.current = navigator.geolocation.watchPosition(
          sendLocationPing,
          handleLocationError,
          {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: 30000
          }
        );
      };

      if (Capacitor.isNativePlatform()) {
        // 0. Forzar el popup de permisos del sistema operativo primero!
        try {
          const perm = await Geolocation.requestPermissions();
          if (perm.location !== 'granted') {
             setLocationStatus('error');
             setLocationError('GPS denegado por el usuario.');
             return; // Si el usuario lo niega, nos detenemos aquí.
          }
        } catch (e) {
          console.warn("No se pudo lanzar el diálogo de permisos:", e);
        }

        // MODO NATIVO (Capacitor + Background Geolocation)
        
        // GrapheneOS Fallback: Si en 10 segundos no hay ping, activamos GPS web
        const fallbackTimer = setTimeout(() => {
           if (lastPingTimeRef.current === 0) {
              console.warn("GPS nativo atascado (¿Sin Google Play Services?). Cambiando a GPS Web.");
              if (watcherIdRef.current) {
                BackgroundGeolocation.removeWatcher({ id: watcherIdRef.current }).catch(() => {});
                watcherIdRef.current = null;
              }
              startWebWatching();
           }
        }, 10000);

        try {
          watcherIdRef.current = await BackgroundGeolocation.addWatcher(
            {
              backgroundMessage: 'La app está enviando tu ubicación en segundo plano.',
              backgroundTitle: 'GPS Activo',
              requestPermissions: true,
              stale: false,
              distanceFilter: 10 // Enviar ping cada 10 metros de movimiento
            },
            (location, error) => {
              if (error) {
                if (error.code === 'NOT_AUTHORIZED') {
                  setLocationError('Permiso de GPS en todo momento denegado.');
                  setLocationStatus('error');
                } else {
                  handleLocationError(error);
                }
                return;
              }
              if (location) {
                clearTimeout(fallbackTimer); // Si hubo éxito, cancelamos el fallback
                sendLocationPing(location);
              }
            }
          );
        } catch (error) {
          clearTimeout(fallbackTimer);
          handleLocationError(error);
        }
      } else {
        // MODO WEB (Navegador Estándar)
        startWebWatching();
      }
    };

  useEffect(() => {
    return () => {
      if (Capacitor.isNativePlatform() && watcherIdRef.current) {
        BackgroundGeolocation.removeWatcher({ id: watcherIdRef.current });
      } else if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return { locationStatus, locationError, startGPS };
}
