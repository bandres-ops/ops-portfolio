import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { MapPin, RefreshCw, Wifi, WifiOff, Clock3, Users, Navigation, Route, Flag, Trash2, Edit3, Plus, X, Layers, ChevronDown, ChevronUp, LockKeyhole, BellRing } from 'lucide-react';

import { EmptyState } from '../components/ui/EmptyState';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/access';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { PageLoader } from '../components/ui/PageLoader';
import { MapSearch } from '../components/ui/MapSearch';
import { PageHeader } from '../components/ui/PageHeader';
import { StatStrip } from '../components/ui/StatStrip';
import UpgradeCard from '../components/entitlements/UpgradeCard';
import CheckpointEditorDialog from '../components/checkpoints/CheckpointEditorDialog';
import CheckpointRouteGuardDialog from '../components/checkpoints/CheckpointRouteGuardDialog';
import { getCheckpointEditorCoordinates, getCheckpointStartState, useMapSearchLocation } from '../hooks/useMapSearchLocation';
import { claimNavigationRequest, useMapViewport, watchUserMapInteraction } from '../hooks/useMapViewport';
import { handleCheckpointEntry, subscribeToCheckpointAlerts } from '../utils/checkpointAlerts';

import 'leaflet/dist/leaflet.css';
import {
  HISTORY_WINDOW_HOURS,
  DEFAULT_CENTER,
  normalizeLocation,
  formatTime,
  formatReverseGeocodeResult,
  buildLatestLocations,
  parseTimestamp,
  groupHistoryByStaff,
  buildPopupHtml,
  buildCheckpointPopupHtml,
  buildViewLocations,
  getLatestLocationTimestamp,
  LOCATION_STATUS_LABELS,
  getStaffInsideCheckpoint as getStaffInsideCheckpointData,
  escapeHtml,
} from '../utils/mapUtils';

const reverseGeocodeCache = new Map();

function MapPopover({ open, anchorRef, onClose, label, className = '', children }) {
  const popoverRef = useRef(null);
  const [position, setPosition] = useState({ left: 8, top: 8, maxHeight: 320 });

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!open || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popover = popoverRef.current;
    const width = popover?.offsetWidth || 320;
    const height = popover?.offsetHeight || Math.min(window.innerHeight * 0.7, 420);
    const gutter = 12;
    const below = window.innerHeight - rect.bottom - gutter;
    const above = rect.top - gutter;
    const placeAbove = below < Math.min(height, 260) && above > below;
    const maxHeight = Math.max(160, Math.min(window.innerHeight - gutter * 2, placeAbove ? above : below));
    setPosition({
      left: Math.max(gutter, Math.min(rect.left, window.innerWidth - width - gutter)),
      top: placeAbove ? Math.max(gutter, rect.top - Math.min(height, maxHeight) - 8) : rect.bottom + 8,
      maxHeight,
    });
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const onPointerDown = (event) => {
      if (popoverRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorRef, onClose, open, updatePosition]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div ref={popoverRef} role="dialog" aria-label={label} style={{ left: position.left, top: position.top, maxHeight: position.maxHeight }} className={`fixed z-[1000] overflow-y-auto rounded-2xl border border-white/10 bg-[#07110D]/[.98] p-2 shadow-[0_24px_70px_rgba(0,0,0,.48)] backdrop-blur-xl ${className}`}>
      {children}
    </div>,
    document.body,
  );
}

const addAttendanceSummary = (checkpointList, controls) => checkpointList.map((checkpoint) => {
  const control = controls.find((item) => String(item.id) === String(checkpoint.attendanceControlId));
  return {
    ...checkpoint,
    attendanceSummary: control ? {
      expected: Number(control.expected || 0),
      present: Number(control.present || 0),
      pending: Number(control.pending || 0),
      status: control.status,
    } : null,
  };
});

export default function OperationalMapPage({ embedded = false, incidents = [], routes = [], selectedRouteId = null, onIncidentSelect, onRouteSelect, onCreateRoute, onAlertStaff, onSnapshotChange, staffCommand, navigatorMode }) {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPanel = searchParams.get('panel') || searchParams.get('tab');
  const resolvedNavigatorMode = navigatorMode || (requestedPanel === 'checkpoints' ? 'checkpoints' : 'all');
  const showNavigator = resolvedNavigatorMode !== 'none';
  const toast = useToast();
  const { user } = useAuth();
  const { status: checkpointsStatus, allowed: checkpointsAllowed, retry: retryCheckpoints } = useFeatureEntitlement(eventId, FEATURE_CODES.CHECKPOINTS);
  const { status: vehiclesStatus, allowed: vehiclesAllowed } = useFeatureEntitlement(eventId, FEATURE_CODES.VEHICLE_TRACKING);
  const canUpdateCheckpoints = hasPermission(user?.permissions, 'location.update');
  const canReadLocations = hasPermission(user?.permissions, 'location.read');
  const canManageRoutes = ['owner', 'admin'].includes(user?.accessScope || user?.role);
  
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layersButtonRef = useRef(null);
  const teamButtonRef = useRef(null);
  const { selectedSearchLocation, selectSearchLocation, clearSearchLocation } = useMapSearchLocation(mapInstanceRef);
  const { applyInitialViewport, markViewportControlled } = useMapViewport(eventId);
  const markerLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const checkpointLayerRef = useRef(null);
  const incidentLayerRef = useRef(null);
  const vehicleLayerRef = useRef(null);
  const socketRef = useRef(null);
  const lastStaffNavigationRef = useRef(null);
  const lastCheckpointNavigationRef = useRef(null);

  const [locations, setLocations] = useState([]);
  const [vehiclePositions, setVehiclePositions] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);
  const [vehicleTrail, setVehicleTrail] = useState([]);
  const [routePoints, setRoutePoints] = useState([]);
  const [checkpoints, setCheckpoints] = useState([]);
  const [attendanceControls, setAttendanceControls] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [selectedCheckpointId, setSelectedCheckpointId] = useState(null);
  const [expandedCheckpointHistoryId, setExpandedCheckpointHistoryId] = useState(null);
  const [editor, setEditor] = useState(null);
  const [routeGuard, setRouteGuard] = useState(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [locationSelectionMode, setLocationSelectionMode] = useState(false);
  const [pendingLocation, setPendingLocation] = useState(null);
  const [selectionDraft, setSelectionDraft] = useState(null);
  const [activeTab, setActiveTab] = useState(resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints' ? 'checkpoints' : 'staff');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingCheckpoints, setSavingCheckpoints] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [checkpointError, setCheckpointError] = useState('');
  const [connected, setConnected] = useState(false);
  const [historyEnabled, setHistoryEnabled] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [openMapMenu, setOpenMapMenu] = useState(null);
  const [visibleLayers, setVisibleLayers] = useState({ staff: true, checkpoints: true, routes: true, incidents: true, vehicles: true });
  const [staffAddresses, setStaffAddresses] = useState({});
  const [selectionCursor, setSelectionCursor] = useState(null);
  const navigatorVisible = showNavigator && activeTab === 'checkpoints';
  const closeMapMenu = useCallback(() => setOpenMapMenu(null), []);

  useEffect(() => {
    setActiveTab(resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints' ? 'checkpoints' : 'staff');
  }, [requestedPanel, resolvedNavigatorMode]);

  const selectTab = (tab) => {
    setActiveTab(tab);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (tab === 'checkpoints') next.set('panel', 'checkpoints');
      else {
        next.delete('panel');
        next.delete('tab');
      }
      return next;
    }, { replace: true });
  };

  const startNewCheckpoint = () => {
    const startState = getCheckpointStartState(selectedSearchLocation);
    if (startState.locationSelectionMode) markViewportControlled();
    setEditor(startState.editor);
    setSelectionDraft(null);
    setPendingLocation(startState.pendingLocation);
    setLocationSelectionMode(startState.locationSelectionMode);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('action');
      return next;
    }, { replace: true });
  };

  const openCheckpointPanel = () => selectTab('checkpoints');

  const closeCheckpointPanel = () => {
    setLocationSelectionMode(false);
    setPendingLocation(null);
    setSelectionDraft(null);
    setEditor(null);
    setActiveTab('staff');
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('panel');
      next.delete('tab');
      next.delete('action');
      return next;
    }, { replace: true });
  };

  const toggleCheckpointPanel = () => {
    if (showNavigator && resolvedNavigatorMode === 'checkpoints') closeCheckpointPanel();
    else openCheckpointPanel();
  };

  useEffect(() => {
    if (searchParams.get('action') !== 'create-checkpoint' || !checkpointsAllowed || !canUpdateCheckpoints) return;
    startNewCheckpoint();
    // The action is consumed by startNewCheckpoint without forcing the list panel open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, checkpointsAllowed, canUpdateCheckpoints]);

  const cancelLocationSelection = () => {
    setLocationSelectionMode(false);
    setPendingLocation(null);
    if (selectionDraft) setEditor(selectionDraft);
    setSelectionDraft(null);
  };

  const changeCheckpointLocation = () => {
    if (!editor) return;
    setSelectionDraft(editor);
    setPendingLocation({ lat: Number(editor.lat), lng: Number(editor.lng), radius: Number(editor.radius) || 50 });
    setEditor(null);
    setLocationSelectionMode(true);
  };

  const focusCheckpoint = (checkpoint) => {
    setSelectedCheckpointId(checkpoint?.id || null);
    if (!mapInstanceRef.current || checkpoint?.lat == null || checkpoint?.lng == null) return;
    markViewportControlled();
    mapInstanceRef.current.flyTo([checkpoint.lat, checkpoint.lng], 17, { animate: true, duration: 1.2 });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMapSearch = useCallback((lat, lon, displayName) => {
    const selected = selectSearchLocation(lat, lon, displayName);
    if (selected) markViewportControlled();
  }, [markViewportControlled, selectSearchLocation]);

  const fetchLocations = async (showSpinner = true, includeHistory = historyEnabled) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);
    setError('');
    if (includeHistory) setHistoryError('');
    setCheckpointError('');

    try {
      const requests = [api.get(`/api/events/${eventId}/locations`)];
      const checkpointsIndex = checkpointsStatus === 'ready' && checkpointsAllowed
        ? requests.push(api.get(`/api/events/${eventId}/settings/checkpoints`)) - 1
        : -1;
      const attendanceIndex = canManageRoutes
        ? requests.push(api.get(`/api/events/${eventId}/attendance-controls`)) - 1
        : -1;
      const historyIndex = includeHistory ? requests.length : -1;
      if (includeHistory) {
        requests.push(api.get(`/api/events/${eventId}/locations`, { params: { history: 'true', hours: HISTORY_WINDOW_HOURS } }));
      }
      const vehiclesIndex = vehiclesAllowed && canReadLocations ? requests.length : -1;
      if (vehiclesIndex !== -1) requests.push(api.get(`/api/events/${eventId}/operations/vehicles/positions`));

      const results = await Promise.allSettled(requests);
      const latestResult = results[0];
      if (latestResult.status === 'rejected') throw latestResult.reason;
      const latestRes = latestResult.value;
      const checkpointsResult = checkpointsIndex === -1 ? null : results[checkpointsIndex];
      const attendanceResult = attendanceIndex === -1 ? null : results[attendanceIndex];
      const historyResult = includeHistory ? results[historyIndex] : null;
      const vehiclesResult = vehiclesIndex === -1 ? null : results[vehiclesIndex];
      
      const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
      setLocations(nextLocations);
      if (vehiclesResult?.status === 'fulfilled') setVehiclePositions(vehiclesResult.value.data?.data?.items || []);
      
      const attendanceRows = attendanceResult?.status === 'fulfilled' ? attendanceResult.value.data?.data?.items || [] : [];
      if (checkpointsResult?.status === 'fulfilled') {
        setCheckpoints(addAttendanceSummary(checkpointsResult.value.data?.data?.checkpoints || [], attendanceRows));
      } else if (checkpointsResult?.status === 'rejected') {
        setCheckpoints([]);
        setCheckpointError(checkpointsResult.reason?.response?.data?.error?.message || 'No pudimos cargar los checkpoints.');
      }
      if (attendanceResult?.status === 'fulfilled') {
        setAttendanceControls(attendanceRows);
      } else if (attendanceResult?.status === 'rejected') {
        setAttendanceControls([]);
      }

      if (includeHistory && historyResult?.status === 'fulfilled') {
        const nextRoutePoints = (historyResult.value.data?.data?.locations || []).map(normalizeLocation);
        setRoutePoints(nextRoutePoints);
      } else if (includeHistory && historyResult?.status === 'rejected') {
        setRoutePoints([]);
        setHistoryError(historyResult.reason?.response?.data?.error?.message || 'No pudimos cargar el historial de recorridos.');
      } else {
        setRoutePoints([]);
      }

    } catch (err) {
      console.error(err);
      const message = err.response?.data?.error?.message || 'No se pudieron cargar las ubicaciones o checkpoints.';
      setError(message);
      toast.error(message);
    } finally {
      if (showSpinner) setLoading(false);
      else setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLocations(true, historyEnabled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, historyEnabled, toast, checkpointsStatus, checkpointsAllowed, vehiclesAllowed, canReadLocations, canManageRoutes]);

  useEffect(() => {
    if (!embedded) return undefined;
    const fallbackRefresh = window.setInterval(() => {
      fetchLocations(false, historyEnabled);
    }, 30000);
    return () => window.clearInterval(fallbackRefresh);
    // The embedded Command Center owns the bounded fallback refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, eventId, historyEnabled]);

  useEffect(() => {
    const socket = createEventSocket(eventId);
    socketRef.current = socket;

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
        if (existingLocation && parseTimestamp(normalized.timestamp) < parseTimestamp(existingLocation.timestamp || existingLocation.last_seen_at)) return prev;
        const next = prev.map((item) => (
          item.staff_id === payload.staffId
            ? { ...item, ...normalized, full_name: item.full_name, email: item.email, role: item.role, staff_status: item.staff_status }
            : item
        ));
        if (!prev.some((item) => item.staff_id === payload.staffId)) return next;
        return next;
      });

      if (historyEnabled) setRoutePoints((prev) => [...prev, normalized]);
    };

    const onVehiclePositionUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      setVehiclePositions((previous) => [...previous.filter((vehicle) => vehicle.id !== payload.vehicleId), payload]);
      if (payload.vehicleId === selectedVehicleId && payload.tracking?.position) {
        setVehicleTrail((previous) => previous.some((point) => point.capturedAt === payload.tracking.position.capturedAt) ? previous : [...previous, payload.tracking.position]);
      }
    };
    const onVehicleTrackingUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      fetchLocations(false, false);
    };
    const onAttendanceUpdate = (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      fetchLocations(false, false);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('staff:locations-update', onStaffLocationUpdate);
    socket.on('vehicle.position.updated', onVehiclePositionUpdate);
    socket.on('vehicle.tracking.updated', onVehicleTrackingUpdate);
    socket.on('attendance.updated', onAttendanceUpdate);
    const unsubscribeCheckpointAlerts = subscribeToCheckpointAlerts(socket, {
      eventId,
      onAlert: (alert) => handleCheckpointEntry(alert, {
        toast: embedded ? null : toast,
        refreshHistory: () => fetchLocations(false, false),
      }),
      onExit: !embedded ? (alert) => toast.info(`${alert.staffName || 'Staff'} salió de ${alert.checkpointName || 'un checkpoint'}`) : undefined,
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
  }, [embedded, eventId, historyEnabled, selectedVehicleId, toast]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const saveCheckpoints = async (newCheckpoints) => {
    setSavingCheckpoints(true);
    try {
      await api.patch(`/api/events/${eventId}/settings/checkpoints`, { checkpoints: newCheckpoints });
      setCheckpoints(addAttendanceSummary(newCheckpoints, attendanceControls));
      toast.success('Checkpoints guardados exitosamente');
      return true;
    } catch (err) {
      toast.error('Error guardando checkpoints');
      return false;
    } finally {
      setSavingCheckpoints(false);
    }
  };

  const deleteCheckpoint = (id) => {
    if (!window.confirm('¿Eliminar este punto de control?')) return;
    const linked = routes.filter((route) => (route.checkpoint_items || route.checkpoints || []).some((item) => String(item.checkpointId || item.id || item.checkpoint_id) === String(id)));
    if (linked.length) {
      setRouteGuard({ checkpoint: checkpoints.find((checkpoint) => String(checkpoint.id) === String(id)), routes: linked });
      return;
    }
    const next = checkpoints.filter(c => c.id !== id);
    saveCheckpoints(next);
  };

  const deleteRoutesAndCheckpoint = async () => {
    setRouteBusy(true);
    try {
      await Promise.all(routeGuard.routes.map((route) => api.delete(`/api/events/${eventId}/operations/routes/${route.id}`)));
      setRouteGuard(null);
      await saveCheckpoints(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
    } finally { setRouteBusy(false); }
  };

  const replaceCheckpointAndDelete = async (replacementByRoute) => {
    setRouteBusy(true);
    try {
      await Promise.all(routeGuard.routes.map((route) => {
        const currentIds = (route.checkpoint_items || route.checkpoints || []).map((item) => String(item.checkpointId || item.id || item.checkpoint_id));
        const checkpointIds = currentIds.map((checkpointId) => checkpointId === String(routeGuard.checkpoint.id) ? replacementByRoute[route.id] : checkpointId);
        return api.patch(`/api/events/${eventId}/operations/routes/${route.id}`, { checkpointIds });
      }));
      setRouteGuard(null);
      await saveCheckpoints(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
    } finally { setRouteBusy(false); }
  };

  const handleCheckpointSubmit = async (event) => {
    event.preventDefault();
    if (!editor || !canUpdateCheckpoints) return;

    const { lat, lng } = getCheckpointEditorCoordinates(editor);
    const radius = Number(editor.radius);
    if (!editor.name?.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(radius) || radius <= 0) {
      toast.error('Completá un nombre, coordenadas válidas y un radio mayor a cero.');
      return;
    }

    const checkpointId = editor.id || crypto.randomUUID();
    const normalized = {
      id: checkpointId,
      name: editor.name.trim(),
      description: editor.description?.trim() || '',
      lat,
      lng,
      radius,
      ...(editor.attendanceControlId ? { attendanceControlId: editor.attendanceControlId } : {}),
    };
    const createAttendance = Boolean(editor.attendanceEnabled && !editor.attendanceControlId);
    const next = editor.id
      ? checkpoints.map((checkpoint) => checkpoint.id === editor.id ? normalized : checkpoint)
      : [...checkpoints, normalized];
    if (await saveCheckpoints(next)) {
      if (createAttendance) {
        try {
          const nextPosition = Math.max(0, ...attendanceControls.map((control) => Number(control.position) || 0)) + 1;
          const created = await api.post(`/api/events/${eventId}/attendance-controls`, { name: normalized.name, position: nextPosition });
          const controlId = created.data?.data?.control?.id;
          if (!controlId) throw new Error('No se recibió el identificador del padrón.');
          setAttendanceControls((current) => [...current, created.data.data.control]);
          const linked = next.map((checkpoint) => checkpoint.id === normalized.id ? { ...checkpoint, attendanceControlId: controlId } : checkpoint);
          if (await saveCheckpoints(linked)) {
            const { data } = await api.get(`/api/events/${eventId}/attendance-controls`);
            const rows = data?.data?.items || [];
            setAttendanceControls(rows);
            setCheckpoints(addAttendanceSummary(linked, rows));
            toast.success('Punto de control y asistencia configurados.');
          } else {
            toast.error('El punto se guardó, pero no se pudo asociar el padrón. Editalo para volver a vincularlo.');
          }
        } catch (requestError) {
          toast.error(requestError.response?.data?.error?.message || 'El punto se guardó, pero no se pudo crear su padrón de asistencia. Podés editarlo e intentarlo de nuevo.');
        }
      }
      setEditor(null);
      setPendingLocation(null);
      clearSearchLocation();
    }
  };

  const viewLocations = useMemo(() => {
    return buildViewLocations(locations, nowTick).map((location) => {
      const key = location.latitude == null || location.longitude == null ? null : `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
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
            const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(location.latitude)}&lon=${encodeURIComponent(location.longitude)}&zoom=18&addressdetails=1`, {
              headers: { 'Accept-Language': 'es' },
              signal: controller.signal,
            });
            if (response.ok) address = formatReverseGeocodeResult(await response.json());
          } catch (requestError) {
            if (requestError.name === 'AbortError') return;
          }
          address = address || 'Dirección no disponible';
          reverseGeocodeCache.set(key, address);
          await new Promise((resolve) => window.setTimeout(resolve, 1050));
        }
        if (!cancelled) setStaffAddresses((current) => ({ ...current, [location.staff_id]: { key, label: address } }));
      }
    };

    void resolveAddresses();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [locations, staffAddresses]);
  const visibleStaff = viewLocations;
  const mappedStaff = viewLocations;

  useEffect(() => {
    if (!selectedStaffId && viewLocations.length) setSelectedStaffId(viewLocations[0].staff_id);
  }, [selectedStaffId, viewLocations]);

  const routeGroups = useMemo(() => {
    if (!historyEnabled) return [];
    const visiblePoints = selectedStaffId
      ? routePoints.filter((point) => point.staff_id === selectedStaffId)
      : routePoints;
    return groupHistoryByStaff(visiblePoints);
  }, [historyEnabled, routePoints, selectedStaffId]);

  const activeCount = viewLocations.length;
  const onlineCount = viewLocations.filter((location) => location.is_online).length;
  const knownLocationCount = viewLocations.filter((location) => location.latitude != null && location.longitude != null).length;
  const lastUpdate = getLatestLocationTimestamp(viewLocations);

  useEffect(() => {
    onSnapshotChange?.({
      locations: viewLocations,
      checkpoints,
      activeCount,
      onlineCount,
      lastUpdate,
      connected,
      loading,
    });
  }, [activeCount, checkpoints, connected, lastUpdate, loading, onSnapshotChange, onlineCount, viewLocations]);

  const focusStaff = (location) => {
    setSelectedStaffId(location.staff_id);
    if (location.latitude != null && location.longitude != null && mapInstanceRef.current) {
      markViewportControlled();
      mapInstanceRef.current.flyTo([location.latitude, location.longitude], 17, { animate: true, duration: 1.2 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const requestedStaffId = staffCommand?.staffId || searchParams.get('staff');
    if (!requestedStaffId) return;
    const requestKey = staffCommand?.commandId != null
      ? `command:${eventId}:${staffCommand.commandId}`
      : `query:${eventId}:${requestedStaffId}`;
    const location = viewLocations.find((item) => String(item.staff_id) === String(requestedStaffId));
    if (!location || !claimNavigationRequest(lastStaffNavigationRef, requestKey)) return;
    if (staffCommand?.history) setHistoryEnabled(true);
    focusStaff(location);
    // A monotonically increasing command id makes repeated focus actions explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, searchParams, staffCommand?.commandId, viewLocations]);

  useEffect(() => {
    const checkpointId = searchParams.get('checkpoint');
    if (!checkpointId) return;
    const checkpoint = checkpoints.find((item) => String(item.id) === String(checkpointId));
    if (!checkpoint || !claimNavigationRequest(lastCheckpointNavigationRef, `${eventId}:${checkpointId}`)) return;
    focusCheckpoint(checkpoint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkpoints, eventId, searchParams]);

  const getCheckpointActivity = (checkpoint) => getStaffInsideCheckpointData(viewLocations, checkpoint).length;

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      zoomControl: false,
      preferCanvas: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      dragging: true,
      touchZoom: true,
    }).setView(DEFAULT_CENTER, 4);

    L.tileLayer(CARTO_VOYAGER_TILE_URL, {
      attribution: CARTO_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const markers = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);
    const checks = L.layerGroup().addTo(map);
    const incidentsLayer = L.layerGroup().addTo(map);
    const vehiclesLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markerLayerRef.current = markers;
    routeLayerRef.current = routes;
    checkpointLayerRef.current = checks;
    incidentLayerRef.current = incidentsLayer;
    vehicleLayerRef.current = vehiclesLayer;
    const unwatchUserInteraction = watchUserMapInteraction(map, markViewportControlled);
    window.setTimeout(() => map.invalidateSize({ pan: false }), 0);

    return () => {
      map.remove();
      unwatchUserInteraction();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      routeLayerRef.current = null;
      checkpointLayerRef.current = null;
      incidentLayerRef.current = null;
      vehicleLayerRef.current = null;
    };
  }, [markViewportControlled]);

  const toggleLayer = (layer) => {
    setVisibleLayers((current) => ({ ...current, [layer]: !current[layer] }));
  };

  const createRoute = () => {
    if (!vehiclesAllowed) {
      navigate(`/event/${eventId}/operations/routes`);
      return;
    }
    if (onCreateRoute) onCreateRoute();
    else navigate(`/event/${eventId}/operations/routes?action=create`);
  };

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return undefined;
    const invalidate = () => map.invalidateSize({ pan: false });
    const frame = window.requestAnimationFrame(invalidate);
    const timer = window.setTimeout(invalidate, 240);
    window.addEventListener('resize', invalidate);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('resize', invalidate);
    };
  }, [navigatorVisible]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !locationSelectionMode) return undefined;

    const handleMapClick = (event) => {
      const nextLocation = {
        lat: Number(event.latlng.lat.toFixed(7)),
        lng: Number(event.latlng.lng.toFixed(7)),
      };
      const nextEditor = {
        ...(selectionDraft || { id: '', name: '', description: '', radius: '50' }),
        ...nextLocation,
      };
      setPendingLocation({ ...nextLocation, radius: Number(nextEditor.radius) || 50 });
      setSelectionDraft(null);
      setLocationSelectionMode(false);
      setEditor(nextEditor);
    };

    const handleMouseMove = (event) => setSelectionCursor(map.latLngToContainerPoint(event.latlng));
    const clearCursor = () => setSelectionCursor(null);

    map.on('click', handleMapClick);
    map.on('mousemove', handleMouseMove);
    map.on('mouseout', clearCursor);
    return () => {
      map.off('click', handleMapClick);
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', clearCursor);
      setSelectionCursor(null);
    };
  }, [locationSelectionMode, selectionDraft]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    const routeLayer = routeLayerRef.current;
    const checkpointLayer = checkpointLayerRef.current;
    const incidentLayer = incidentLayerRef.current;
    const vehicleLayer = vehicleLayerRef.current;
    if (!map || !markerLayer || !routeLayer || !checkpointLayer || !incidentLayer || !vehicleLayer) return;

    markerLayer.clearLayers();
    routeLayer.clearLayers();
    checkpointLayer.clearLayers();
    incidentLayer.clearLayers();
    vehicleLayer.clearLayers();

    const previewLocation = pendingLocation || selectedSearchLocation;
    if (previewLocation && Number.isFinite(previewLocation.lat) && Number.isFinite(previewLocation.lng)) {
      const previewRadius = Number(previewLocation.radius) || 50;
      L.circle([previewLocation.lat, previewLocation.lng], {
        color: '#00E887',
        fillColor: '#00E887',
        fillOpacity: 0.12,
        weight: 2,
        dashArray: '6 5',
        radius: previewRadius,
      }).addTo(checkpointLayer);

      L.marker([previewLocation.lat, previewLocation.lng], {
        icon: L.divIcon({
          className: 'checkpoint-preview-icon',
          html: '<div style="width:18px;height:18px;border-radius:50% 50% 50% 0;background:#00E887;border:3px solid white;box-shadow:0 3px 8px rgba(0,0,0,.35);transform:rotate(-45deg)"><span style="display:block;width:5px;height:5px;border-radius:50%;background:#12302A;margin:4px auto"></span></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 18],
        }),
      }).addTo(checkpointLayer).bindTooltip('Ubicación seleccionada', { direction: 'top', offset: [0, -12] });
    }

    if (visibleLayers.checkpoints) checkpoints.forEach((c) => {
      const activityCount = getCheckpointActivity(c);
      const selected = selectedCheckpointId === c.id;
      const active = activityCount > 0;
      const color = active ? '#00E887' : '#7C8787';

      L.circle([c.lat, c.lng], {
        color,
        fillColor: color,
        fillOpacity: selected ? 0.24 : 0.12,
        weight: selected ? 3 : 2,
        dashArray: selected ? undefined : '5 5',
        radius: c.radius || 50,
      }).addTo(checkpointLayer).bindPopup(buildCheckpointPopupHtml(c), { closeButton: false });

      L.marker([c.lat, c.lng], {
        icon: L.divIcon({
          className: `checkpoint-marker ${active ? 'is-active' : 'is-idle'} ${selected ? 'is-selected' : ''}`,
          html: `<div class="checkpoint-marker__halo" style="--checkpoint-color:${color}"><span class="checkpoint-marker__dot"></span></div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
      }).addTo(checkpointLayer)
        .on('click', () => setSelectedCheckpointId(c.id))
        .bindTooltip(c.name, { direction: 'top', offset: [0, -16] });
    });

    if (visibleLayers.incidents) incidents
      .filter((incident) => incident.status === 'OPEN' || incident.status === 'IN_PROGRESS')
      .filter((incident) => incident.latitude != null && incident.longitude != null)
      .forEach((incident) => {
        const severityColor = incident.severity === 'CRITICAL' ? '#E55353' : incident.severity === 'HIGH' ? '#D99016' : '#6B8CFF';
        const marker = L.marker([Number(incident.latitude), Number(incident.longitude)], {
          icon: L.divIcon({
            className: 'incident-marker',
            html: `<div style="width:32px;height:32px;border-radius:10px 10px 10px 3px;transform:rotate(-45deg);background:${severityColor};border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center"><span style="color:white;font-weight:900;font-size:14px;transform:rotate(45deg)">!</span></div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 30],
          }),
        });
        marker.bindPopup(`<div style="min-width:190px"><strong>${escapeHtml(incident.title)}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(incident.type || 'OTHER')} · ${escapeHtml(incident.severity || 'MEDIUM')}</div><div style="font-size:12px;margin-top:4px">${escapeHtml(incident.status || 'OPEN')}</div></div>`, { closeButton: false });
        marker.on('click', () => onIncidentSelect?.(incident));
        incidentLayer.addLayer(marker);
      });

    if (visibleLayers.vehicles) vehiclePositions
      .filter((vehicle) => vehicle.status !== 'INACTIVE' && vehicle.tracking?.position && ['LIVE', 'STALE', 'OFFLINE'].includes(vehicle.tracking.state))
      .forEach((vehicle) => {
        const current = vehicle.tracking.position;
        const stale = vehicle.tracking.state !== 'LIVE';
        const marker = L.marker([current.lat, current.lng], {
          icon: L.divIcon({
            className: `vehicle-marker ${stale ? 'is-stale' : ''}`,
            html: `<div style="width:32px;height:32px;border-radius:9px;background:${stale ? '#6B7280' : '#2563EB'};border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:white;font-size:16px">▣</div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        });
        marker.bindPopup(`<div style="min-width:190px"><strong>${escapeHtml(vehicle.name || 'Vehículo')}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(vehicle.type || 'OTHER')}${vehicle.identifier ? ` · ${escapeHtml(vehicle.identifier)}` : ''}</div><div style="font-size:12px;margin-top:4px">${stale ? 'STALE · última posición conocida' : 'LIVE'}</div><div style="font-size:12px;margin-top:4px">Última señal: ${formatTime(vehicle.tracking.lastSeen)}</div></div>`, { closeButton: false });
        marker.on('click', () => {
          setSelectedVehicleId(vehicle.id);
          void api.get(`/api/events/${eventId}/operations/vehicles/${vehicle.id}/history`, { params: { limit: 2000 } }).then((response) => setVehicleTrail(response.data.data?.points || [])).catch(() => setVehicleTrail([]));
        });
        vehicleLayer.addLayer(marker);
      });

    if (visibleLayers.routes && vehicleTrail.length > 1) {
      const trailPath = vehicleTrail.map((point) => [point.lat, point.lng]);
      L.polyline(trailPath, { color: '#111827', weight: 7, opacity: 0.42, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
      L.polyline(trailPath, { color: '#F97316', weight: 4, opacity: 0.95, dashArray: '2 7', lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer).bindTooltip('Recorrido real del vehículo', { sticky: true });
    }

    if (visibleLayers.routes) routes.filter((route) => route.geometry?.type === 'LineString' && route.geometry.coordinates?.length > 1).forEach((route) => {
      const selected = route.id === selectedRouteId;
      const palette = ['#6B8CFF', '#00B8A9', '#D99016', '#A56BFF', '#E55353'];
      const color = palette[Math.abs(String(route.id).split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % palette.length];
      const path = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const line = L.polyline(path, { color, weight: selected ? 7 : 4, opacity: selected ? 1 : 0.72, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
      line.bindTooltip(`${route.name} · ${route.status}`, { sticky: true });
      line.on('click', () => onRouteSelect?.(route));
    });

    const points = mappedStaff.filter((location) => location.latitude != null && location.longitude != null);

    if (visibleLayers.routes && historyEnabled) {
      routeGroups.forEach((group) => {
        const routeColor = group.latest?.is_online ? '#00E887' : '#6B8CFF';
        const routePath = group.points.map((point) => [point.latitude, point.longitude]);

        if (routePath.length > 1) {
          L.polyline(routePath, { color: '#07110D', weight: 7, opacity: 0.45 }).addTo(routeLayer);
          L.polyline(routePath, { color: routeColor, weight: 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
        }
        if (routePath.length > 0) {
          L.circleMarker(routePath[0], { radius: 5, color: '#07110D', fillColor: '#6B8CFF', fillOpacity: 1, weight: 2 }).addTo(routeLayer).bindTooltip('Inicio', { direction: 'top' });
          L.circleMarker(routePath[routePath.length - 1], { radius: 7, color: '#07110D', fillColor: routeColor, fillOpacity: 1, weight: 2 }).addTo(routeLayer).bindTooltip('Última ubicación', { direction: 'top' });
        }
        group.points.forEach((point, index) => {
          L.circleMarker([point.latitude, point.longitude], {
            radius: index === group.points.length - 1 ? 5 : 3,
            color: routeColor,
            weight: 1,
            fillColor: routeColor,
            fillOpacity: index === group.points.length - 1 ? 0.95 : 0.45,
          }).addTo(routeLayer);
        });
      });
    }

    if (visibleLayers.staff) points.forEach((location) => {
      if (location.accuracy && location.accuracy <= 500) { 
        L.circle([location.latitude, location.longitude], {
          radius: location.accuracy,
          color: location.is_online ? '#00E887' : '#929A9D',
          weight: 1,
          fillColor: location.is_online ? '#00E887' : '#929A9D',
          fillOpacity: 0.15,
        }).addTo(markerLayer);
      }

      const roleColor = location.role === 'coordinator' ? '#E55353' : location.role === 'lead' ? '#D99016' : '#00E887';
      const bgColor = location.is_online ? roleColor : '#303538';
      const opacityClass = location.is_online ? '' : 'opacity: 0.8; filter: grayscale(1);';
      const initials = (location.full_name || '??').substring(0, 2).toUpperCase();

      const selected = selectedStaffId === location.staff_id;
      const icon = L.divIcon({
        className: `staff-marker ${selected ? 'is-selected' : ''}`,
        html: `<div class="staff-marker__dot" style="background-color: ${bgColor}; ${opacityClass}">${initials}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const marker = L.marker([location.latitude, location.longitude], { icon });
      marker.bindPopup(buildPopupHtml(location), { closeButton: false, maxWidth: 260, className: 'rounded-xl overflow-hidden shadow-xl border-0 font-sans' });
      marker.on('click', () => focusStaff(location));
      markerLayer.addLayer(marker);
    });

    if (!selectedSearchLocation && points.length > 0) {
      applyInitialViewport(() => {
        const bounds = L.latLngBounds(points.map((location) => [location.latitude, location.longitude]));
        if (checkpoints.length > 0) checkpoints.forEach(c => bounds.extend([c.lat, c.lng]));
        if (points.length === 1 && checkpoints.length === 0) map.setView([points[0].latitude, points[0].longitude], 15);
        else map.fitBounds(bounds.pad(0.18), { animate: true });
      });
    }
  }, [historyEnabled, routeGroups, mappedStaff, vehiclePositions, vehicleTrail, checkpoints, incidents, routes, selectedRouteId, pendingLocation, selectedSearchLocation, selectedCheckpointId, selectedStaffId, visibleLayers, onIncidentSelect, onRouteSelect, applyInitialViewport]);

  const getStaffInsideCheckpoint = (checkpoint) => {
    return getStaffInsideCheckpointData(viewLocations, checkpoint);
  };

  return (
    <div className={`flex ${embedded ? 'h-full min-h-0' : 'h-screen'} bg-background relative page-transition-enter overflow-hidden`}>
      {!embedded && <Sidebar eventId={eventId} />}
      <main className={`flex-1 min-w-0 ${embedded ? 'flex h-full min-h-0 flex-col p-0' : 'p-4 sm:p-5 lg:p-8 overflow-y-auto'} relative z-10 custom-scrollbar`}>
        
        {/* Header */}
        {!embedded && <PageHeader
          title="Mapa Operativo"
          subtitle="Seguimiento en tiempo real del staff activo del evento."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border ${connected ? 'bg-semantic-success/10 text-success border-semantic-success/20' : 'bg-input-background text-text-muted border-border'}`}>
                {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
                {connected ? 'En vivo' : 'Reconectando'}
              </span>
              {canReadLocations && <button
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border transition-colors ${historyEnabled ? 'bg-brand-green/10 text-brand-primary border-brand-green/30' : 'bg-surface text-text-secondary border-border hover:text-text-primary'}`}
                onClick={() => {
                  setHistoryEnabled((value) => !value);
                  if (historyEnabled) setSelectedStaffId(null);
                }}
              >
                <Route size={14} />
                {historyEnabled ? 'Historial activo' : 'Ver historial'}
              </button>}
              {checkpointsAllowed && canUpdateCheckpoints && activeTab === 'checkpoints' && <Button variant="primary" size="compact" onClick={startNewCheckpoint}>
                <Plus size={14} />
                Nuevo checkpoint
              </Button>}
              <Button variant="secondary" size="compact" onClick={() => fetchLocations(false)} disabled={refreshing}>
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              </Button>
            </div>
          }
        />}

        <PageErrorBanner message={error} onRetry={() => fetchLocations(true, historyEnabled)} className="mb-6" />
        {historyEnabled && historyError && <PageErrorBanner message={historyError} onRetry={() => fetchLocations(false, true)} className="mb-6" />}
        {false && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-primary/30 bg-brand-primary/5 px-4 py-3 text-sm">
            <span>El mapa en vivo y el GPS están disponibles con Pro.</span>
            <Button variant="outline" onClick={() => {}}>Ver Pro</Button>
          </div>
        )}

        {/* Stats */}
        {!embedded && <StatStrip
          className="mb-8"
          items={[
            { label: 'Staff Activos', value: activeCount, icon: Users, color: 'default' },
            { label: 'Ubicación reciente', value: onlineCount, icon: MapPin, color: 'success' },
            { label: 'Puntos de control', value: checkpoints.length, icon: Flag, color: 'warning' },
            { label: 'Última actualización', value: formatTime(lastUpdate), icon: Clock3, color: 'metric' },
          ]}
        />}

        {false && embedded && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-2.5 sm:px-4">
            <p className="min-w-0 text-[11px] text-text-secondary sm:text-xs">
              <span className="font-semibold text-text-primary">{activeCount} staff</span>
              <span className="mx-1.5 text-text-muted">·</span>{onlineCount} online
              <span className="mx-1.5 text-text-muted">·</span>{checkpoints.length} checkpoints
              <span className="mx-1.5 text-text-muted">·</span>Actualizado {lastUpdate ? formatTime(lastUpdate) : '--:--'}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${connected ? 'bg-semantic-success/10 text-success' : 'bg-semantic-warning/10 text-warning'}`}>
                {connected ? <Wifi size={12} /> : <WifiOff size={12} />}{connected ? 'En vivo' : 'Reconectando'}
              </span>
              {canReadLocations && <Button variant={historyEnabled ? 'primary' : 'ghost'} size="compact" onClick={() => { setHistoryEnabled((value) => !value); if (historyEnabled) setSelectedStaffId(null); }}><Route size={13} />{historyEnabled ? 'Historial activo' : 'Historial'}</Button>}
              {checkpointsAllowed && <Button variant={showNavigator && resolvedNavigatorMode === 'checkpoints' ? 'secondary' : 'ghost'} size="compact" onClick={toggleCheckpointPanel}><Flag size={13} />Checkpoints</Button>}
              {checkpointsAllowed && canUpdateCheckpoints && <Button variant="primary" size="compact" onClick={startNewCheckpoint}><Plus size={13} />Checkpoint</Button>}
              <Button variant="ghost" size="compact" aria-label="Actualizar mapa" onClick={() => fetchLocations(false)} disabled={refreshing}><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /></Button>
            </div>
          </div>
        )}

        {/* Map Layout */}
        <div className={`relative min-h-0 flex-1 overflow-hidden bg-surface ${embedded ? '' : 'rounded-2xl border border-border shadow-sm'}`}>
          
          {/* Map Canvas */}
          <div className={`relative z-0 flex min-w-0 flex-col overflow-hidden bg-surface ${embedded ? 'h-full' : 'h-full rounded-xl border border-border shadow-sm'}`}>
            {/* Map Action Bar */}
            <div className={`pointer-events-auto absolute left-5 top-5 z-[400] flex min-h-14 items-center gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[#07110D]/95 p-2 shadow-[0_18px_45px_rgba(0,0,0,.34)] backdrop-blur-xl custom-scrollbar ${navigatorVisible ? 'right-5 xl:right-[25rem]' : 'right-5'}`}>
              <div className="flex min-w-max flex-1 items-center gap-2 xl:min-w-0">
                <button ref={layersButtonRef} type="button" aria-expanded={openMapMenu === 'layers'} onClick={() => setOpenMapMenu((current) => current === 'layers' ? null : 'layers')} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[.035] px-3 text-xs font-semibold text-white transition hover:border-brand-primary/60 hover:bg-white/[.07]"><Layers size={15} />Capas<ChevronDown size={13} /></button>
                <button type="button" onClick={() => selectTab('checkpoints')} className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${activeTab === 'checkpoints' ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary' : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'}`}><MapPin size={15} />Checkpoints<ChevronDown size={13} /></button>
                <button type="button" onClick={() => { setHistoryEnabled((value) => !value); if (historyEnabled) setSelectedStaffId(null); }} className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${historyEnabled ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary' : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'}`}><Route size={15} />Rutas<ChevronDown size={13} /></button>
                <div className="min-w-[12rem] flex-1"><MapSearch onSelectLocation={handleMapSearch} onInvalidateSelection={clearSearchLocation} /></div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {canUpdateCheckpoints && <button type="button" onClick={checkpointsAllowed ? startNewCheckpoint : () => selectTab('checkpoints')} disabled={checkpointsStatus === 'loading'} className="flex h-10 items-center gap-1.5 rounded-xl border border-brand-primary bg-brand-primary px-3.5 text-xs font-bold text-[#07110D] shadow-[0_0_18px_rgba(0,232,135,.22)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"><Plus size={15}/>Nuevo checkpoint</button>}
                {canManageRoutes && <button type="button" onClick={createRoute} disabled={vehiclesStatus === 'loading'} title={vehiclesStatus === 'ready' && !vehiclesAllowed ? 'Disponible con Enterprise' : 'Crear una ruta'} className={`flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60 ${vehiclesAllowed ? 'border-brand-primary/70 bg-white/[.035] text-white hover:bg-brand-primary/10' : 'border-white/15 bg-white/[.035] text-text-secondary hover:border-brand-primary/40'}`}>{vehiclesAllowed ? <Plus size={15}/> : <LockKeyhole size={14}/>}Nueva ruta</button>}
                {showNavigator && <button ref={teamButtonRef} type="button" aria-expanded={openMapMenu === 'team'} onClick={() => setOpenMapMenu((current) => current === 'team' ? null : 'team')} className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${openMapMenu === 'team' ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary' : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60'}`} aria-label="Mostrar equipo en campo"><Users size={15}/>Equipo en campo <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{viewLocations.length}</span><ChevronDown size={13}/></button>}
              </div>
            </div>

            <MapPopover open={openMapMenu === 'layers'} anchorRef={layersButtonRef} onClose={closeMapMenu} label="Capas visibles" className="w-48">
              <div className="px-2 pb-1.5 pt-1 text-[11px] font-bold text-text-muted">MOSTRAR EN EL MAPA</div>
              {[["staff", "Equipo"], ["checkpoints", "Checkpoints"], ["routes", "Rutas"], ["incidents", "Incidentes"], ["vehicles", "Vehículos"]].map(([id, label]) => <button key={id} type="button" role="menuitemcheckbox" aria-checked={visibleLayers[id]} onClick={() => toggleLayer(id)} className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-text-secondary transition hover:bg-white/[.07] hover:text-white"><span>{label}</span><span className={`grid h-4 w-4 place-items-center rounded-full border ${visibleLayers[id] ? 'border-brand-primary bg-brand-primary shadow-[0_0_8px_rgba(0,232,135,.35)]' : 'border-white/25'}`}>{visibleLayers[id] && <span className="h-1.5 w-1.5 rounded-full bg-[#07110D]" />}</span></button>)}
            </MapPopover>

            <MapPopover open={openMapMenu === 'team'} anchorRef={teamButtonRef} onClose={closeMapMenu} label="Equipo en campo" className="w-[min(24rem,calc(100vw-1.5rem))]">
              <div className="flex items-center justify-between gap-4 border-b border-white/10 px-3 py-2.5">
                <div><h2 className="text-sm font-bold text-white">Equipo en campo</h2><p className="mt-0.5 text-xs text-text-secondary">{visibleStaff.length} integrantes activos · {knownLocationCount} con última ubicación conocida · {onlineCount} con ubicación reciente.</p></div>
                <div className="shrink-0 text-right"><strong className="text-sm text-white">{onlineCount}</strong><span className="ml-1 text-xs text-text-muted">ubicaciones recientes</span></div>
              </div>
              {loading ? <div className="px-3 py-5 text-center text-sm text-text-secondary">Cargando ubicaciones…</div> : !visibleStaff.length ? <div className="px-3 py-5 text-center text-sm text-text-secondary">No hay integrantes del equipo con ubicación para este evento.</div> : <div className="py-1">
                {visibleStaff.map((location) => {
                  const hasCoords = location.latitude != null && location.longitude != null;
                  const selected = selectedStaffId === location.staff_id;
                  const initials = (location.full_name || 'ST').split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
                  return <div key={location.staff_id} className={`flex items-center gap-2 rounded-xl px-2 py-2 transition ${selected ? 'bg-brand-primary/[.09]' : 'hover:bg-white/[.045]'}`}>
                    <button type="button" disabled={!hasCoords} onClick={() => { focusStaff(location); closeMapMenu(); }} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left disabled:cursor-not-allowed disabled:opacity-55" title={hasCoords ? `Ubicar a ${location.full_name || 'staff'} en el mapa` : 'Esta persona todavía no compartió su ubicación'}>
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border text-xs font-bold ${selected ? 'border-brand-primary text-brand-primary' : 'border-white/15 text-white'}`}>{initials}</span>
                      <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-white">{location.full_name || 'Staff'}</span><span className={`h-2 w-2 shrink-0 rounded-full ${location.location_status === 'active' ? 'bg-brand-primary' : location.location_status === 'stale' ? 'bg-warning' : 'bg-text-muted'}`} /></span><span className="mt-0.5 block truncate text-xs text-text-secondary">{location.role || 'Staff operativo'} · {LOCATION_STATUS_LABELS[location.location_status] || 'Sin ubicación'}</span><span className="mt-0.5 block truncate text-xs text-text-muted">{hasCoords ? location.address_label || 'Buscando dirección…' : 'Sin ubicación registrada'}</span></span>
                      <Navigation size={15} className="shrink-0 text-text-muted" />
                    </button>
                    {canReadLocations && <button type="button" aria-label={`Ver historial de ${location.full_name || 'staff'}`} title="Ver historial" onClick={() => { setSelectedStaffId(location.staff_id); setHistoryEnabled(true); if (hasCoords) focusStaff(location); closeMapMenu(); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-brand-primary/50 hover:text-brand-primary"><Clock3 size={15} /></button>}
                    {onAlertStaff && <button type="button" aria-label={`Enviar alerta a ${location.full_name || 'staff'}`} title="Enviar alerta" onClick={() => { onAlertStaff(location); closeMapMenu(); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-warning/50 hover:text-warning"><BellRing size={15} /></button>}
                  </div>;
                })}
              </div>}
            </MapPopover>

            <div className={`relative min-h-[420px] w-full flex-1 z-0 ${embedded ? '' : 'h-[clamp(500px,64vh,680px)]'}`}>
              {locationSelectionMode && (
                <div role="status" aria-live="polite" className="absolute bottom-5 left-1/2 z-[401] -translate-x-1/2"><Button type="button" variant="secondary" size="compact" onClick={cancelLocationSelection}>Cancelar checkpoint</Button><span className="sr-only">Mové el cursor y hacé click para ubicar el checkpoint</span></div>
              )}
              <div ref={mapRef} className="absolute inset-0 z-0" style={{ cursor: locationSelectionMode ? 'none' : 'grab' }} />
              {locationSelectionMode && selectionCursor && <div aria-hidden="true" className="pointer-events-none absolute z-[402] -translate-x-1/2 -translate-y-1/2" style={{ left: selectionCursor.x, top: selectionCursor.y }}><span className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-brand-primary shadow-[0_0_0_7px_rgba(0,232,135,.22),0_0_0_14px_rgba(0,232,135,.10),0_10px_28px_rgba(0,0,0,.45)]"><span className="h-3.5 w-3.5 rounded-full bg-[#07110D]" /><span className="absolute -bottom-7 whitespace-nowrap rounded-lg border border-brand-primary/30 bg-[#07110D]/95 px-2.5 py-1 text-[10px] font-bold text-brand-primary shadow-lg">Crear checkpoint aquí</span></span></div>}
            </div>
            {embedded && <button type="button" onClick={() => navigate(`/event/${eventId}/operations/incidents`)} className="absolute bottom-5 left-5 z-[400] inline-flex h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-[#07110D]/95 px-4 text-xs font-semibold text-white shadow-[0_14px_35px_rgba(0,0,0,.32)] backdrop-blur-xl transition hover:border-brand-primary/50"><span className={`h-2.5 w-2.5 rounded-full ${(incidents || []).some((item) => item.severity === 'CRITICAL') ? 'bg-danger' : 'bg-brand-primary'}`} />{(incidents || []).some((item) => item.severity === 'CRITICAL') ? `${(incidents || []).filter((item) => item.severity === 'CRITICAL').length} incidentes críticos` : 'Sin incidentes críticos'}<ChevronUp size={14} className="ml-1 text-text-muted" /></button>}
            
            {historyEnabled && (
              <div className="p-3 bg-background border-t border-border text-xs font-medium text-text-secondary">
                Mostrando trayectoria generada con pings de las últimas <span className="font-bold text-text-primary">{HISTORY_WINDOW_HOURS} horas</span>.
              </div>
            )}
          </div>

          {/* Sidebar Tabs */}
          {navigatorVisible && <div className="absolute bottom-auto right-5 top-5 z-[410] flex max-h-[calc(100%-2.5rem)] w-[min(23rem,calc(100%-2.5rem))] min-h-0 flex-col overflow-hidden rounded-[1.4rem] border border-white/10 bg-[#07110D]/95 shadow-[0_24px_70px_rgba(0,0,0,.42)] backdrop-blur-xl">
            <div className="shrink-0 border-b border-white/10 px-5 py-4">
              <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-base font-bold text-white"><Flag size={18} className="text-brand-primary" />Checkpoints ({checkpoints.length})</h2><button type="button" onClick={closeCheckpointPanel} className="rounded-lg border border-white/10 p-2 text-text-secondary hover:border-brand-primary/50 hover:text-white" aria-label="Cerrar checkpoints"><X size={17} /></button></div>
            </div>

            {loading || checkpointsStatus === 'loading' ? (
              <div className="p-8 flex justify-center"><PageLoader text="Preparando mapa…" detail="Ubicando puntos operativos y actividad reciente." variant="map" /></div>
            ) : checkpointsStatus === 'error' ? (
              <div className="p-4"><PageErrorBanner message="No pudimos verificar el acceso a checkpoints." onRetry={retryCheckpoints} /></div>
            ) : !checkpointsAllowed && activeTab === 'checkpoints' ? (
              <div className="p-4"><UpgradeCard compact title="Checkpoints" description="Definí puntos de control geográficos para supervisar la operación de tu evento." icon={Flag} /></div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                {checkpointError && activeTab === 'checkpoints' && <PageErrorBanner message={checkpointError} onRetry={() => fetchLocations(false, historyEnabled)} className="mb-3" />}
                <div className="flex flex-col gap-3">
                  {checkpointsAllowed && checkpoints.map((c) => {
                    const staffInside = getStaffInsideCheckpoint(c);
                    const activityCount = staffInside.length;
                    const crossings = c.crossings || [];
                    const visibleCrossings = expandedCheckpointHistoryId === c.id ? crossings : crossings.slice(0, 3);
                    const checkpointRoutes = routes.filter((route) => (route.checkpoint_items || route.checkpoints || []).some((item) => String(item.id || item.checkpoint_id) === String(c.id)));
                    return (
                      <div key={c.id} onClick={() => focusCheckpoint(c)} className={`p-4 bg-background border rounded-xl relative overflow-hidden group cursor-pointer hover:border-brand-green hover:shadow-sm ${selectedCheckpointId === c.id ? 'border-brand-green ring-1 ring-brand-green/40' : 'border-border'}`}>
                        <div className="absolute top-0 bottom-0 left-0 w-1 bg-brand-primary" />
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="min-w-0">
                            <div className="font-bold text-text-primary truncate" title={c.name}>{c.name}</div>
                            <div className="text-xs text-text-secondary mt-0.5">Radio: <span className="font-semibold">{c.radius}m</span></div>
                            {c.attendanceSummary && <div className="mt-1 text-[11px] font-semibold text-brand-primary">Asistencia {c.attendanceSummary.present}/{c.attendanceSummary.expected} · {c.attendanceSummary.pending} pendientes</div>}
                            <div className={`mt-1 text-[11px] font-semibold ${activityCount > 0 ? 'text-brand-primary' : 'text-text-muted'}`}>{activityCount > 0 ? `${activityCount} staff dentro` : 'Sin actividad actual'}</div>
                          </div>
                          {canUpdateCheckpoints && <div className="flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                            <button aria-label={`Editar ${c.name}`} onClick={(event) => { event.stopPropagation(); setEditor({ ...c, lat: String(c.lat), lng: String(c.lng), radius: String(c.radius) }); }} className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors">
                              <Edit3 size={16} />
                            </button>
                            <button aria-label={`Eliminar ${c.name}`} onClick={(event) => { event.stopPropagation(); deleteCheckpoint(c.id); }} className="p-1.5 text-text-muted hover:text-semantic-error hover:bg-semantic-error/10 rounded-lg transition-colors">
                              <Trash2 size={16} />
                            </button>
                          </div>}
                        </div>
                        <div className="mt-3 pt-3 border-t border-border-subtle flex flex-col gap-1 text-sm">
                          <span className="font-semibold text-text-primary">Staff adentro: {staffInside.length}</span>
                          {staffInside.length > 0 && (
                            <span className="text-[11px] text-text-secondary leading-tight mt-1">
                              {staffInside.map(s => s.full_name).join(', ')}
                            </span>
                          )}
                          <div className="mt-2 border-t border-border-subtle pt-2">
                            <span className="text-xs font-semibold text-text-primary">Cruzaron: {crossings.length}</span>
                            {crossings.length > 0 && <ul className="mt-1 space-y-1">
                              {visibleCrossings.map((crossing) => <li key={crossing.staffId} className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                                <span className="min-w-0 truncate">✓ {crossing.staffName}{crossing.crossingCount > 1 ? ` · ${crossing.crossingCount} cruces` : ''}</span>
                                <time className="shrink-0">{formatTime(crossing.lastCrossedAt)}</time>
                              </li>)}
                            </ul>}
                            {crossings.length > 3 && <button type="button" className="mt-1 text-[11px] font-semibold text-brand-primary" onClick={(event) => { event.stopPropagation(); setExpandedCheckpointHistoryId(expandedCheckpointHistoryId === c.id ? null : c.id); }}>
                              {expandedCheckpointHistoryId === c.id ? 'Ver menos' : 'Ver todos'}
                            </button>}
                          </div>
                          {checkpointRoutes.length > 0 && <span className="mt-1 text-[11px] text-text-secondary">Rutas: {checkpointRoutes.map((route) => route.name).join(', ')}</span>}
                          {resolvedNavigatorMode === 'checkpoints' && <Button type="button" variant="ghost" size="compact" className="mt-2 self-start" onClick={(event) => { event.stopPropagation(); navigate(`/event/${eventId}/operations/map?checkpoint=${c.id}`); }}><MapPin size={13} /> Ver en mapa</Button>}
                        </div>
                      </div>
                    )
                  })}

                  {checkpointsAllowed && checkpoints.length === 0 && (
                    <EmptyState icon={Flag} title="Sin checkpoints" message="Todavía no hay checkpoints configurados para este evento." compact />
                  )}
                </div>
              </div>
            )}
          </div>}
        </div>
        <CheckpointEditorDialog
          checkpoint={editor}
          allowAttendance={canManageRoutes}
          attendanceControls={attendanceControls.map((control) => ({
            ...control,
            checkpointId: checkpoints.find((checkpoint) => String(checkpoint.attendanceControlId) === String(control.id))?.id || null,
          }))}
          locationLabel={!editor?.id ? selectedSearchLocation?.displayName : null}
          saving={savingCheckpoints}
          onClose={() => { setEditor(null); setPendingLocation(null); }}
          onChange={(nextEditor) => {
            setEditor(nextEditor);
            if (pendingLocation) setPendingLocation((current) => current ? { ...current, radius: Number(nextEditor.radius) || 50 } : current);
          }}
          onChangeLocation={changeCheckpointLocation}
          onSubmit={handleCheckpointSubmit}
        />
        <CheckpointRouteGuardDialog checkpoint={routeGuard?.checkpoint} routes={routeGuard?.routes || []} checkpoints={checkpoints} busy={routeBusy || savingCheckpoints} onClose={() => setRouteGuard(null)} onDeleteRoutes={deleteRoutesAndCheckpoint} onReplace={replaceCheckpointAndDelete} />
      </main>
    </div>
  );
}
