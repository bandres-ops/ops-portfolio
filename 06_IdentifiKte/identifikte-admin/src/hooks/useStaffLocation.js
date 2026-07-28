import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { Capacitor, registerPlugin } from '@capacitor/core';

// Registrar plugin de Capacitor (solo funciona en nativo)
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const PING_INTERVAL = 30000; // 30 seconds

export function useStaffLocation(eventId, isStaff, enabled = true) {
  const watchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  const [locationStatus, setLocationStatus] = useState('idle'); // 'idle', 'loading', 'success', 'error'
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (!isStaff || !eventId || !enabled) return;

    setLocationStatus('loading');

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
      
      try {
        lastPingTimeRef.current = now;
        await api.post(`/api/events/${eventId}/location`, {
          latitude,
          longitude,
          accuracy,
          timestamp
        });
      } catch (err) {
        console.error('Failed to ping staff location:', err);
      }
    };

    const handleLocationError = (error) => {
      setLocationStatus('error');
      setLocationError('Error de GPS: ' + (error.message || error.code));
    };

    let watcherId = null;

    const startWatching = async () => {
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
        // MODO NATIVO (Capacitor + Background Geolocation)
        
        // GrapheneOS Fallback: Si en 10 segundos no hay ping, activamos GPS web
        const fallbackTimer = setTimeout(() => {
           if (lastPingTimeRef.current === 0) {
              console.warn("GPS nativo atascado (¿Sin Google Play Services?). Cambiando a GPS Web.");
              if (watcherId) {
                BackgroundGeolocation.removeWatcher({ id: watcherId }).catch(() => {});
                watcherId = null;
              }
              startWebWatching();
           }
        }, 10000);

        try {
          watcherId = await BackgroundGeolocation.addWatcher(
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

    startWatching();

    return () => {
      if (Capacitor.isNativePlatform() && watcherId) {
        BackgroundGeolocation.removeWatcher({ id: watcherId });
      } else if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [eventId, isStaff]);

  return { locationStatus, locationError };
}
