import { useOperationalAddresses } from './useOperationalAddresses.js';
import { useOperationalLiveUpdates } from './useOperationalLiveUpdates.js';
import { useOperationalLocationLoading } from './useOperationalLocationLoading.js';
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import api from '../services/api';

import { buildViewLocations } from '../utils/mapUtils';
const reverseGeocodeCache = new Map();
export function useOperationalLocations({
  eventId,
  embedded,
  vehiclesAllowed,
  canReadLocations,
  toast,
  loadCheckpointSnapshot,
  applyCheckpointSnapshot,
  setCheckpointError,
}) {
  const [locations, setLocations] = useState([]);

  const [vehiclePositions, setVehiclePositions] = useState([]);

  const [selectedVehicleId, setSelectedVehicleId] = useState(null);

  const [vehicleTrail, setVehicleTrail] = useState([]);

  const [routePoints, setRoutePoints] = useState([]);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState('');

  const [historyError, setHistoryError] = useState('');

  const [connected, setConnected] = useState(false);

  const [historyEnabled, setHistoryEnabled] = useState(false);

  const [nowTick, setNowTick] = useState(() => Date.now());

  const [staffAddresses, setStaffAddresses] = useState({});
  const requestSequence = useRef(0);
  const { fetchLocations } = useOperationalLocationLoading({
    historyEnabled,
    requestSequence,
    setLoading,
    setRefreshing,
    setError,
    setHistoryError,
    setCheckpointError,
    eventId,
    loadCheckpointSnapshot,
    vehiclesAllowed,
    canReadLocations,
    setLocations,
    setVehiclePositions,
    applyCheckpointSnapshot,
    setRoutePoints,
    toast,
    embedded,
  });
  useOperationalLiveUpdates({
    historyEnabled,
    selectedVehicleId,
    fetchLocations,
    eventId,
    setConnected,
    setLocations,
    setRoutePoints,
    setVehiclePositions,
    setVehicleTrail,
    embedded,
    toast,
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);
  const viewLocations = useMemo(() => {
    return buildViewLocations(locations, nowTick).map((location) => {
      const key =
        location.latitude == null || location.longitude == null
          ? null
          : `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
      const resolved = staffAddresses[location.staff_id];
      return { ...location, address_label: resolved?.key === key ? resolved.label : null };
    });
  }, [locations, nowTick, staffAddresses]);
  useOperationalAddresses({
    locations,
    staffAddresses,
    reverseGeocodeCache,
    encodeURIComponent,
    setStaffAddresses,
  });
  const selectVehicle = useCallback(
    (vehicle) => {
      setSelectedVehicleId(vehicle.id);
      void api
        .get(`/api/events/${eventId}/operations/vehicles/${vehicle.id}/history`, { params: { limit: 2000 } })
        .then((response) => setVehicleTrail(response.data.data?.points || []))
        .catch(() => setVehicleTrail([]));
    },
    [eventId]
  );
  return {
    locations,
    vehiclePositions,
    vehicleTrail,
    routePoints,
    historyEnabled,
    setHistoryEnabled,
    loading,
    refreshing,
    error,
    historyError,
    connected,
    viewLocations,
    fetchLocations,
    selectVehicle,
  };
}
