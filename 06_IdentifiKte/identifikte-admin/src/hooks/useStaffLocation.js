import { useEffect, useRef } from 'react';
import api from '../services/api';

const PING_INTERVAL = 30000; // 30 seconds

export function useStaffLocation(eventId, isStaff) {
  const watchIdRef = useRef(null);
  const lastPingTimeRef = useRef(0);

  useEffect(() => {
    // Only track if the user is staff and we have an eventId
    if (!isStaff || !eventId || !navigator.geolocation) {
      return;
    }

    const sendLocationPing = async (position) => {
      const now = Date.now();
      // Throttle pings to avoid spamming the backend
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
      console.error('Geolocation error:', error.message);
    };

    // Watch position with high accuracy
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
}
