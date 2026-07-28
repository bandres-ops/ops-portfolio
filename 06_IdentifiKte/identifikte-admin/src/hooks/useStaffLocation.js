import { useEffect, useRef, useState, useCallback } from 'react';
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

    // Limpiar intento anterior
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setLocationStatus('loading');
    setLocationError('');

    // Paso 1: Pedir permisos nativos si estamos en la app
    if (Capacitor.isNativePlatform()) {
      try {
        const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (perm.location !== 'granted') {
          setLocationStatus('error');
          setLocationError('Permiso denegado');
          return;
        }
      } catch (permErr) {
        // Si el plugin de Capacitor falla (ej: Google Play Services no disponible),
        // NO nos detenemos. El permiso puede ya estar dado en Configuración del teléfono.
        // Seguimos adelante e intentamos con la API web.
        console.warn('Capacitor permissions failed, trying web API:', permErr.message || permErr);
      }
    }

    // Paso 2: Usar la API WEB pura del navegador (navigator.geolocation)
    // Esta API funciona en TODOS los WebViews de Android, incluyendo GrapheneOS,
    // siempre y cuando los permisos nativos estén dados (ya sea por el paso 1 o manualmente).
    if (!navigator.geolocation) {
      setLocationStatus('error');
      setLocationError('GPS no soportado');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      // Éxito: recibimos coordenadas
      (position) => {
        setLocationStatus('success');
        setLocationError('');
        sendPing(
          position.coords.latitude,
          position.coords.longitude,
          position.coords.accuracy
        );
      },
      // Error: algo falló
      (error) => {
        setLocationStatus('error');
        // Mostrar el error REAL para que el usuario pueda reportarlo
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setLocationError('Permiso denegado');
            break;
          case error.POSITION_UNAVAILABLE:
            setLocationError('GPS no disponible');
            break;
          case error.TIMEOUT:
            setLocationError('Timeout GPS');
            break;
          default:
            setLocationError('Error: ' + error.message);
        }
      },
      // Opciones
      {
        enableHighAccuracy: true,
        timeout: 60000, // 60 segundos para cold start sin A-GPS
        maximumAge: 15000,
      }
    );
  }, [isStaff, eventId, sendPing]);

  // Cleanup al desmontar
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  return { locationStatus, locationError, startGPS };
}
