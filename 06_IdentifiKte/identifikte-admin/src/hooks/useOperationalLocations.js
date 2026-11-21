import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { handleCheckpointEntry, subscribeToCheckpointAlerts } from '../utils/checkpointAlerts';
import {
  HISTORY_WINDOW_HOURS,
  normalizeLocation,
  formatReverseGeocodeResult,
  buildLatestLocations,
  parseTimestamp,
  buildViewLocations,
} from '../utils/mapUtils';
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
  const fetchLocations = useCallback(
    async (showSpinner = true, includeHistory = historyEnabled) => {
      const request = ++requestSequence.current;
      if (showSpinner) setLoading(true);
      else setRefreshing(true);
      setError('');
      if (includeHistory) setHistoryError('');
      setCheckpointError('');

      try {
        const requests = [api.get(`/api/events/${eventId}/locations`)];
        requests.push(loadCheckpointSnapshot());
        const historyIndex = includeHistory ? requests.length : -1;
        if (includeHistory) {
          requests.push(
            api.get(`/api/events/${eventId}/locations`, {
              params: { history: 'true', hours: HISTORY_WINDOW_HOURS },
            })
          );
        }
        const vehiclesIndex = vehiclesAllowed && canReadLocations ? requests.length : -1;
        if (vehiclesIndex !== -1)
          requests.push(api.get(`/api/events/${eventId}/operations/vehicles/positions`));

        const results = await Promise.allSettled(requests);
        if (request !== requestSequence.current) return;
        const latestResult = results[0];
        if (latestResult.status === 'rejected') throw latestResult.reason;
        const latestRes = latestResult.value;
        const checkpointSnapshot = results[1];
        const historyResult = includeHistory ? results[historyIndex] : null;
        const vehiclesResult = vehiclesIndex === -1 ? null : results[vehiclesIndex];

        const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
        setLocations(nextLocations);
        if (vehiclesResult?.status === 'fulfilled')
          setVehiclePositions(vehiclesResult.value.data?.data?.items || []);

        if (checkpointSnapshot.status === 'fulfilled') applyCheckpointSnapshot(checkpointSnapshot.value);

        if (includeHistory && historyResult?.status === 'fulfilled') {
          const nextRoutePoints = (historyResult.value.data?.data?.locations || []).map(normalizeLocation);
          setRoutePoints(nextRoutePoints);
        } else if (includeHistory && historyResult?.status === 'rejected') {
          setRoutePoints([]);
          setHistoryError(
            historyResult.reason?.response?.data?.error?.message ||
              'No pudimos cargar el historial de recorridos.'
          );
        } else {
          setRoutePoints([]);
        }
      } catch (err) {
        if (request !== requestSequence.current) return;
        console.error(err);
        const message =
          err.response?.data?.error?.message || 'No se pudieron cargar las ubicaciones o checkpoints.';
        setError(message);
        toast.error(message);
      } finally {
        if (request === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      historyEnabled,
      eventId,
      loadCheckpointSnapshot,
      applyCheckpointSnapshot,
      vehiclesAllowed,
      canReadLocations,
      setCheckpointError,
      toast,
    ]
  );
  useEffect(() => {
    fetchLocations(true, historyEnabled);
    return () => {
      requestSequence.current += 1;
    };
  }, [fetchLocations, historyEnabled]);
  useEffect(() => {
    if (!embedded) return undefined;
    const fallbackRefresh = window.setInterval(() => {
      fetchLocations(false, historyEnabled);
    }, 30000);
    return () => window.clearInterval(fallbackRefresh);
    // The embedded Command Center owns the bounded fallback refresh.
  }, [embedded, fetchLocations, historyEnabled]);
  const liveStateRef = useRef({ historyEnabled, selectedVehicleId, fetchLocations });
  useEffect(() => {
    liveStateRef.current = { historyEnabled, selectedVehicleId, fetchLocations };
  }, [historyEnabled, selectedVehicleId, fetchLocations]);
  useEffect(() => {
    const socket = createEventSocket(eventId);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onStaffLocationUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;

      const normalized = normalizeLocation({
        staff_id: payload.staffId,
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy: payload.accuracy,
        timestamp: payload.timestamp,
        last_seen_at: payload.timestamp,
        is_online: true,
      });

      setLocations((prev) => {
        const existingLocation = prev.find((item) => item.staff_id === payload.staffId);
        if (
          existingLocation &&
          parseTimestamp(normalized.timestamp) <
            parseTimestamp(existingLocation.timestamp || existingLocation.last_seen_at)
        )
          return prev;
        const next = prev.map((item) =>
          item.staff_id === payload.staffId
            ? {
                ...item,
                ...normalized,
                full_name: item.full_name,
                email: item.email,
                role: item.role,
                staff_status: item.staff_status,
              }
            : item
        );
        if (!prev.some((item) => item.staff_id === payload.staffId)) return next;
        return next;
      });

      if (liveStateRef.current.historyEnabled) setRoutePoints((prev) => [...prev, normalized]);
    };

    const onVehiclePositionUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      setVehiclePositions((previous) => [
        ...previous.filter((vehicle) => vehicle.id !== payload.vehicleId),
        payload,
      ]);
      if (payload.vehicleId === liveStateRef.current.selectedVehicleId && payload.tracking?.position) {
        setVehicleTrail((previous) =>
          previous.some((point) => point.capturedAt === payload.tracking.position.capturedAt)
            ? previous
            : [...previous, payload.tracking.position]
        );
      }
    };
    const onVehicleTrackingUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      liveStateRef.current.fetchLocations(false, false);
    };
    const onAttendanceUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      liveStateRef.current.fetchLocations(false, false);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('staff:locations-update', onStaffLocationUpdate);
    socket.on('vehicle.position.updated', onVehiclePositionUpdate);
    socket.on('vehicle.tracking.updated', onVehicleTrackingUpdate);
    socket.on('attendance.updated', onAttendanceUpdate);
    const unsubscribeCheckpointAlerts = subscribeToCheckpointAlerts(socket, {
      eventId,
      onAlert: (alert) =>
        handleCheckpointEntry(alert, {
          toast: embedded ? null : toast,
          refreshHistory: () => liveStateRef.current.fetchLocations(false, false),
        }),
      onExit: !embedded
        ? (alert) =>
            toast.info(`${alert.staffName || 'Staff'} salió de ${alert.checkpointName || 'un checkpoint'}`)
        : undefined,
    });

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('staff:locations-update', onStaffLocationUpdate);
      socket.off('vehicle.position.updated', onVehiclePositionUpdate);
      socket.off('vehicle.tracking.updated', onVehicleTrackingUpdate);
      socket.off('attendance.updated', onAttendanceUpdate);
      unsubscribeCheckpointAlerts();
      socket.disconnect();
    };
  }, [embedded, eventId, toast]);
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
  useEffect(() => {
    const pending = locations.filter((location) => {
      if (location.latitude == null || location.longitude == null) return false;
      const key = `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
      return staffAddresses[location.staff_id]?.key !== key;
    });
    if (!pending.length) return undefined;
    const controller = new AbortController();
    let cancelled = false;

    const resolveAddresses = async () => {
      for (const location of pending) {
        if (cancelled) return;
        const key = `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
        let address = reverseGeocodeCache.get(key);
        if (!address) {
          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
                location.latitude
              )}&lon=${encodeURIComponent(location.longitude)}&zoom=18&addressdetails=1`,
              {
                headers: { 'Accept-Language': 'es' },
                signal: controller.signal,
              }
            );
            if (response.ok) address = formatReverseGeocodeResult(await response.json());
          } catch (requestError) {
            if (requestError.name === 'AbortError') return;
          }
          address = address || 'Dirección no disponible';
          reverseGeocodeCache.set(key, address);
          await new Promise((resolve) => window.setTimeout(resolve, 1050));
        }
        if (!cancelled)
          setStaffAddresses((current) => ({ ...current, [location.staff_id]: { key, label: address } }));
      }
    };

    void resolveAddresses();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [locations, staffAddresses]);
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
