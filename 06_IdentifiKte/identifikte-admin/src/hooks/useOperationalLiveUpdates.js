import { useRef } from 'react';
import { useEffect } from 'react';
import { createEventSocket } from '../services/socket';
import { normalizeLocation } from '../utils/mapUtils';
import { parseTimestamp } from '../utils/mapUtils';
import { subscribeToCheckpointAlerts } from '../utils/checkpointAlerts';
import { handleCheckpointEntry } from '../utils/checkpointAlerts';
export function useOperationalLiveUpdates({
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
}) {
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
  }, [
    embedded,
    eventId,
    toast,
    setConnected,
    setLocations,
    setRoutePoints,
    setVehiclePositions,
    setVehicleTrail,
  ]);
  return {};
}
