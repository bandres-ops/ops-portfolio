import { useState, useEffect } from 'react';

export function useTelemetry() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [batteryLevel, setBatteryLevel] = useState(null);
  const [isCharging, setIsCharging] = useState(false);
  const [gpsData, setGpsData] = useState({ lat: null, lng: null, accuracy: null, timestamp: null });
  const [gpsStatus, setGpsStatus] = useState('idle'); // idle | active | error | denied

  // 1. Online / Offline Status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 2. Battery Status (Android/Chrome only usually)
  useEffect(() => {
    let batteryManager = null;

    const handleBatteryUpdate = (battery) => {
      setBatteryLevel(Math.round(battery.level * 100));
      setIsCharging(battery.charging);
    };

    if (navigator.getBattery) {
      navigator.getBattery().then((battery) => {
        batteryManager = battery;
        handleBatteryUpdate(battery);

        battery.addEventListener('levelchange', () => handleBatteryUpdate(battery));
        battery.addEventListener('chargingchange', () => handleBatteryUpdate(battery));
      }).catch(() => {
        // Ignorar errores silentes de batería en iOS u otros navs
      });
    }

    return () => {
      if (batteryManager) {
        batteryManager.removeEventListener('levelchange', () => handleBatteryUpdate(batteryManager));
        batteryManager.removeEventListener('chargingchange', () => handleBatteryUpdate(batteryManager));
      }
    };
  }, []);

  // 3. GPS / Geolocation
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }

    setGpsStatus('active');
    
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setGpsData({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        });
        setGpsStatus('active');
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGpsStatus('denied');
        } else {
          setGpsStatus('error');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  return {
    isOnline,
    batteryLevel,
    isCharging,
    gpsData,
    gpsStatus,
  };
}
