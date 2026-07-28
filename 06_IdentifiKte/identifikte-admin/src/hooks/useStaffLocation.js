import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Geolocation } from '@capacitor/geolocation';

const PING_INTERVAL = 30000; // 30 segundos entre pings al servidor

export function useStaffLocation(eventId, isStaff) {
  const watchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  const [locationStatus, setLocationStatus] = useState('off');
  const [locationError, setLocationError] = useState('');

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
      if (!value) return;
      const pings = JSON.parse(value);
      if (pings.length === 0) return;
      console.log(`Sincronizando mochila offline: ${pings.length} waypoints...`);
      for (const ping of pings) {
        await api.post(`/api/events/${eventId}/location`, ping);
      }
      await Preferences.remove({ key: 'offline_pings' });
      console.log('Mochila sincronizada y vaciada.');
    } catch (e) {
      console.error('Fallo al sincronizar mochila offline:', e);
    }
  };

  const sendLocationPing = async (position) => {
    setLocationStatus('success');
    setLocationError('');

    const now = Date.now();
    if (now - lastPingTimeRef.current < PING_INTERVAL) return;

    // @capacitor/geolocation devuelve coords en position.coords
    const latitude = position.coords?.latitude ?? position.latitude;
    const longitude = position.coords?.longitude ?? position.longitude;
    const accuracy = position.coords?.accuracy ?? position.accuracy;
    const timestamp = position.timestamp
      ? new Date(position.timestamp).toISOString()
      : new Date().toISOString();

    const payload = { latitude, longitude, accuracy, timestamp };

    try {
      lastPingTimeRef.current = now;
      await syncOfflinePings();
      await api.post(`/api/events/${eventId}/location`, payload);
    } catch (err) {
      console.error('Red caída. Guardando en mochila offline.', err);
      await savePingOffline(payload);
    }
  };

  const startGPS = async () => {
    if (!isStaff || !eventId) return;
    
    // Evitar arrancar dos veces
    if (watchIdRef.current !== null) return;
    
    setLocationStatus('loading');

    try {
      if (Capacitor.isNativePlatform()) {
        // Paso 1: pedir permiso explícitamente usando el plugin oficial
        const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (perm.location !== 'granted') {
          setLocationStatus('error');
          setLocationError('Permiso de GPS denegado. Toca para reintentar.');
          return;
        }
      }

      // Paso 2: iniciar rastreo con el plugin oficial
      // En nativo usa el GPS del sistema, en web usa navigator.geolocation
      watchIdRef.current = await Geolocation.watchPosition(
        {
          enableHighAccuracy: true,
          timeout: 30000,
          maximumAge: 10000,
          enableLocationFallback: true, // Usa LocationManager si Play Services no está (GrapheneOS)
        },
        (position, err) => {
          if (err) {
            console.error('GPS watch error:', err);
            setLocationStatus('error');
            setLocationError('Error GPS: ' + (err.message || err.code || 'Desconocido'));
            return;
          }
          if (position) {
            sendLocationPing(position);
          }
        }
      );

    } catch (err) {
      console.error('Error al iniciar GPS:', err);
      setLocationStatus('error');
      setLocationError('No se pudo iniciar el GPS. Toca para reintentar.');
      watchIdRef.current = null;
    }
  };

  // Cleanup al desmontar el componente
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => {});
        watchIdRef.current = null;
      }
    };
  }, []);

  return { locationStatus, locationError, startGPS };
}
