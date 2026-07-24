import { useEffect, useRef, useState } from 'react';
import api from '../services/api';

const PING_INTERVAL = 30000; // 30 seconds

export function useStaffLocation(eventId, isStaff) {
  const watchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);
  const [locationStatus, setLocationStatus] = useState('idle'); // 'idle', 'loading', 'success', 'error'
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (!isStaff || !eventId) return;

    if (!navigator.geolocation) {
      setLocationStatus('error');
      setLocationError('El navegador no soporta geolocalización');
      return;
    }

    setLocationStatus('loading');

    const sendLocationPing = async (position) => {
      setLocationStatus('success');
      setLocationError('');
      
      const now = Date.now();
      if (now - lastPingTimeRef.current < PING_INTERVAL) {
        return;
      }

      const { latitude, longitude, accuracy } = position.coords;
      
      try {
        lastPingTimeRef.current = now;
        await api.post(`/api/events/${eventId}/location`, {
          latitude,
          longitude,
          accuracy,
          timestamp: new Date(position.timestamp).toISOString()
        });
      } catch (err) {
        console.error('Failed to ping staff location:', err);
      }
    };

    const handleLocationError = (error) => {
      setLocationStatus('error');
      switch(error.code) {
        case error.PERMISSION_DENIED:
          setLocationError('Permiso denegado. Activa el GPS.');
          break;
        case error.POSITION_UNAVAILABLE:
          setLocationError('Ubicación no disponible.');
          break;
        case error.TIMEOUT:
          setLocationError('Tiempo de espera agotado.');
          break;
        default:
          setLocationError('Error de GPS: ' + error.message);
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      sendLocationPing,
      handleLocationError,
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 20000
      }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [eventId, isStaff]);

  return { locationStatus, locationError };
}
