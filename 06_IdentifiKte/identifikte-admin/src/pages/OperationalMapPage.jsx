import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { MapPin, RefreshCw, Wifi, WifiOff, Clock3, Users, Navigation, Route, Flag, Trash2, Edit3, Maximize, Plus, X, Layers, ChevronDown, AlertTriangle, Search, PanelRightClose, PanelRightOpen, LockKeyhole } from 'lucide-react';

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

import 'leaflet/dist/leaflet.css';
import {
  HISTORY_WINDOW_HOURS,
  DEFAULT_CENTER,
  normalizeLocation,
  formatTime,
  formatCoords,
  buildLatestLocations,
  groupHistoryByStaff,
  buildPopupHtml,
  buildCheckpointPopupHtml,
  buildViewLocations,
  getLatestLocationTimestamp,
  LOCATION_STATUS_LABELS,
  getStaffInsideCheckpoint as getStaffInsideCheckpointData,
  escapeHtml,
} from '../utils/mapUtils';

export default function OperationalMapPage({ embedded = false, incidents = [], routes = [], selectedRouteId = null, onIncidentSelect, onRouteSelect, onCreateRoute, onSnapshotChange, staffCommand, navigatorMode }) {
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
  const markerLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const checkpointLayerRef = useRef(null);
  const incidentLayerRef = useRef(null);
  const vehicleLayerRef = useRef(null);
  const socketRef = useRef(null);
  const didFitRef = useRef(false);

  const [locations, setLocations] = useState([]);
  const [vehiclePositions, setVehiclePositions] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);
  const [vehicleTrail, setVehicleTrail] = useState([]);
  const [routePoints, setRoutePoints] = useState([]);
  const [checkpoints, setCheckpoints] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [selectedCheckpointId, setSelectedCheckpointId] = useState(null);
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
  const [staffQuery, setStaffQuery] = useState('');
  const [onlyOffline, setOnlyOffline] = useState(false);
  const [navigatorCollapsed, setNavigatorCollapsed] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState({ staff: true, checkpoints: true, routes: true, incidents: true, vehicles: true });
  const navigatorVisible = showNavigator && !navigatorCollapsed;

  useEffect(() => {
    setActiveTab(resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints' ? 'checkpoints' : 'staff');
  }, [requestedPanel, resolvedNavigatorMode]);

  const selectTab = (tab) => {
    setActiveTab(tab);
    setNavigatorCollapsed(false);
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
    setEditor(null);
    setSelectionDraft(null);
    setPendingLocation(null);
    setLocationSelectionMode(true);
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
    mapInstanceRef.current.flyTo([checkpoint.lat, checkpoint.lng], 17, { animate: true, duration: 1.2 });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMapSearch = useCallback((lat, lon) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lon], 14, { animate: true, duration: 1.5 });
    }
  }, []);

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
      const historyResult = includeHistory ? results[historyIndex] : null;
      const vehiclesResult = vehiclesIndex === -1 ? null : results[vehiclesIndex];
      
      const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
      setLocations(nextLocations);
      if (vehiclesResult?.status === 'fulfilled') setVehiclePositions(vehiclesResult.value.data?.data?.items || []);
      
      if (checkpointsResult?.status === 'fulfilled') {
        setCheckpoints(checkpointsResult.value.data?.data?.checkpoints || []);
      } else if (checkpointsResult?.status === 'rejected') {
        setCheckpoints([]);
        setCheckpointError(checkpointsResult.reason?.response?.data?.error?.message || 'No pudimos cargar los checkpoints.');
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

      if (nextLocations.some((item) => item.latitude != null && item.longitude != null)) {
        didFitRef.current = false;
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
  }, [eventId, historyEnabled, toast, checkpointsStatus, checkpointsAllowed, vehiclesAllowed, canReadLocations]);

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

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    
    socket.on('staff:locations-update', (payload) => {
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
        const next = prev.map((item) => (
          item.staff_id === payload.staffId
            ? { ...item, ...normalized, full_name: item.full_name, email: item.email, role: item.role, staff_status: item.staff_status }
            : item
        ));
        if (!prev.some((item) => item.staff_id === payload.staffId)) return next;
        return next;
      });

      if (historyEnabled) setRoutePoints((prev) => [...prev, normalized]);
    });

    socket.on('vehicle.position.updated', (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      setVehiclePositions((previous) => [...previous.filter((vehicle) => vehicle.id !== payload.vehicleId), payload]);
      if (payload.vehicleId === selectedVehicleId && payload.tracking?.position) {
        setVehicleTrail((previous) => previous.some((point) => point.capturedAt === payload.tracking.position.capturedAt) ? previous : [...previous, payload.tracking.position]);
      }
    });
    socket.on('vehicle.tracking.updated', (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;
      fetchLocations(false, false);
    });

    socket.on('geofence:alert', (alert) => {
      if (alert.type === 'enter') toast.success(`ðŸ“  ${alert.staffName || 'Staff'} ingresó a ${alert.checkpointName}`);
      else if (alert.type === 'exit') toast.info(`ðŸ ƒ ${alert.staffName || 'Staff'} salió de ${alert.checkpointName}`);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('staff:locations-update');
      socket.off('vehicle.position.updated');
      socket.off('vehicle.tracking.updated');
      socket.off('geofence:alert');
      socket.disconnect();
    };
  }, [eventId, historyEnabled, selectedVehicleId, toast]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const saveCheckpoints = async (newCheckpoints) => {
    setSavingCheckpoints(true);
    try {
      await api.patch(`/api/events/${eventId}/settings/checkpoints`, { checkpoints: newCheckpoints });
      setCheckpoints(newCheckpoints);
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

    const lat = Number(editor.lat);
    const lng = Number(editor.lng);
    const radius = Number(editor.radius);
    if (!editor.name?.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(radius) || radius <= 0) {
      toast.error('Completá un nombre, coordenadas válidas y un radio mayor a cero.');
      return;
    }

    const normalized = { ...editor, name: editor.name.trim(), description: editor.description?.trim() || '', lat, lng, radius };
    const next = editor.id
      ? checkpoints.map((checkpoint) => checkpoint.id === editor.id ? normalized : checkpoint)
      : [...checkpoints, { ...normalized, id: crypto.randomUUID() }];
    if (await saveCheckpoints(next)) {
      setEditor(null);
      setPendingLocation(null);
    }
  };

  const toggleFullscreen = () => {
    const elem = mapRef.current;
    if (!document.fullscreenElement) {
      elem.requestFullscreen().catch(err => toast.error('Error al entrar a pantalla completa'));
    } else {
      document.exitFullscreen();
    }
  };

  const viewLocations = useMemo(() => {
    return buildViewLocations(locations, nowTick);
  }, [locations, nowTick]);
  const visibleStaff = useMemo(() => viewLocations.filter((location) => {
    const query = staffQuery.trim().toLowerCase();
    const matchesQuery = !query || [location.full_name, location.role].some((value) => String(value || '').toLowerCase().includes(query));
    return matchesQuery && (!onlyOffline || location.location_status !== 'active');
  }), [onlyOffline, staffQuery, viewLocations]);
  const mappedStaff = useMemo(
    () => (onlyOffline ? viewLocations.filter((location) => location.location_status !== 'active') : viewLocations),
    [onlyOffline, viewLocations],
  );

  const routeGroups = useMemo(() => {
    if (!historyEnabled) return [];
    const visiblePoints = selectedStaffId
      ? routePoints.filter((point) => point.staff_id === selectedStaffId)
      : routePoints;
    return groupHistoryByStaff(visiblePoints);
  }, [historyEnabled, routePoints, selectedStaffId]);

  const activeCount = viewLocations.length;
  const onlineCount = viewLocations.filter((location) => location.is_online).length;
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
      mapInstanceRef.current.flyTo([location.latitude, location.longitude], 17, { animate: true, duration: 1.2 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const requestedStaffId = staffCommand?.staffId || searchParams.get('staff');
    if (!requestedStaffId) return;
    const location = viewLocations.find((item) => String(item.staff_id) === String(requestedStaffId));
    if (!location) return;
    if (staffCommand?.history) setHistoryEnabled(true);
    focusStaff(location);
    // A monotonically increasing command id makes repeated focus actions explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, staffCommand?.commandId, viewLocations]);

  useEffect(() => {
    const checkpointId = searchParams.get('checkpoint');
    if (!checkpointId) return;
    const checkpoint = checkpoints.find((item) => String(item.id) === String(checkpointId));
    if (checkpoint) focusCheckpoint(checkpoint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkpoints, searchParams]);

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
    window.setTimeout(() => map.invalidateSize({ pan: false }), 0);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      routeLayerRef.current = null;
      checkpointLayerRef.current = null;
      incidentLayerRef.current = null;
      vehicleLayerRef.current = null;
    };
  }, []);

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

    map.on('click', handleMapClick);
    return () => map.off('click', handleMapClick);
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

    if (pendingLocation && Number.isFinite(pendingLocation.lat) && Number.isFinite(pendingLocation.lng)) {
      const previewRadius = Number(pendingLocation.radius) || 50;
      L.circle([pendingLocation.lat, pendingLocation.lng], {
        color: '#00E887',
        fillColor: '#00E887',
        fillOpacity: 0.12,
        weight: 2,
        dashArray: '6 5',
        radius: previewRadius,
      }).addTo(checkpointLayer);

      L.marker([pendingLocation.lat, pendingLocation.lng], {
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

    if (!didFitRef.current && points.length > 0) {
      const bounds = L.latLngBounds(points.map((location) => [location.latitude, location.longitude]));
      if (checkpoints.length > 0) checkpoints.forEach(c => bounds.extend([c.lat, c.lng]));
      if (points.length === 1 && checkpoints.length === 0) map.setView([points[0].latitude, points[0].longitude], 15);
      else map.fitBounds(bounds.pad(0.18), { animate: true });
      didFitRef.current = true;
    }
  }, [historyEnabled, routeGroups, mappedStaff, vehiclePositions, vehicleTrail, checkpoints, incidents, routes, selectedRouteId, pendingLocation, selectedCheckpointId, selectedStaffId, visibleLayers, onIncidentSelect, onRouteSelect]);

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
            { label: 'En línea', value: onlineCount, icon: MapPin, color: 'success' },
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
        <div className={navigatorVisible ? 'grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm xl:grid-cols-[minmax(0,1fr)_25rem]' : 'min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm'}>
          
          {/* Map Canvas */}
          <div className={`relative z-0 flex min-w-0 flex-col overflow-hidden bg-surface ${embedded ? 'h-full' : 'h-full rounded-xl border border-border shadow-sm'}`}>
            {/* Map Action Bar */}
            <div className="pointer-events-none absolute left-3 right-3 top-3 z-[400] flex flex-wrap items-start justify-between gap-2">
              <div className="pointer-events-auto flex flex-wrap gap-2">
                <div className="relative">
                  <button type="button" aria-expanded={layersOpen} onClick={() => setLayersOpen((value) => !value)} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-base/95 px-3 text-xs font-semibold text-text-primary shadow-md backdrop-blur transition hover:border-brand-green"><Layers size={15} />Capas<ChevronDown size={13} /></button>
                  {layersOpen && <div role="menu" aria-label="Capas visibles" className="absolute left-0 top-11 w-44 overflow-hidden rounded-lg border border-border bg-surface-base/95 p-1.5 shadow-xl backdrop-blur">{[['staff', 'Staff'], ['checkpoints', 'Checkpoints'], ['routes', 'Rutas'], ['incidents', 'Incidentes'], ['vehicles', 'Vehículos']].map(([id, label]) => <button key={id} type="button" role="menuitemcheckbox" aria-checked={visibleLayers[id]} onClick={() => toggleLayer(id)} className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary"><span>{label}</span><span className={`h-2.5 w-2.5 rounded-full ${visibleLayers[id] ? 'bg-brand-primary shadow-[0_0_8px_rgba(0,232,135,.55)]' : 'bg-text-muted/40'}`} /></button>)}</div>}
                </div>
                <button type="button" onClick={() => selectTab('checkpoints')} className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold shadow-md backdrop-blur transition ${activeTab === 'checkpoints' ? 'border-brand-green bg-brand-primary/15 text-brand-primary' : 'border-border bg-surface-base/95 text-text-primary hover:border-brand-green'}`}><MapPin size={15} />Checkpoints<ChevronDown size={13} /></button>
                <button type="button" onClick={() => { setHistoryEnabled((value) => !value); if (historyEnabled) setSelectedStaffId(null); }} className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold shadow-md backdrop-blur transition ${historyEnabled ? 'border-brand-green bg-brand-primary/15 text-brand-primary' : 'border-border bg-surface-base/95 text-text-primary hover:border-brand-green'}`}><Route size={15} />Rutas<ChevronDown size={13} /></button>
                <div className="w-[min(20rem,calc(100vw-2.5rem))]"><MapSearch onSelectLocation={handleMapSearch} /></div>
              </div>
              {historyEnabled && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-surface-base/95 px-3 py-2 text-xs shadow-sm backdrop-blur">
                  <Route size={14} className="text-brand-primary" />
                  <label htmlFor="history-staff" className="text-text-secondary">Recorrido</label>
                  <select id="history-staff" value={selectedStaffId || ''} onChange={(event) => setSelectedStaffId(event.target.value || null)} className="max-w-[150px] rounded-lg border border-border bg-input-background px-2 py-1.5 text-text-primary outline-none">
                    <option value="">Todo el staff</option>
                    {viewLocations.map((location) => <option key={location.staff_id} value={location.staff_id}>{location.full_name || 'Staff'}</option>)}
                  </select>
                </div>
              )}
              <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                <div className="flex gap-1.5">
                  {canUpdateCheckpoints && <button type="button" onClick={checkpointsAllowed ? startNewCheckpoint : () => selectTab('checkpoints')} disabled={checkpointsStatus === 'loading'} className="flex h-9 items-center gap-1.5 rounded-lg border border-brand-primary/50 bg-brand-primary px-2.5 text-xs font-bold text-text-on-brand shadow-sm transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"><Plus size={14}/>Checkpoint</button>}
                  {canManageRoutes && <button type="button" onClick={createRoute} disabled={vehiclesStatus === 'loading'} title={vehiclesStatus === 'ready' && !vehiclesAllowed ? 'Disponible con Enterprise' : 'Crear una ruta'} className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold shadow-sm backdrop-blur transition disabled:cursor-wait disabled:opacity-60 ${vehiclesAllowed ? 'border-brand-primary/50 bg-surface-base/95 text-brand-primary hover:bg-brand-primary/10' : 'border-border bg-surface-base/90 text-text-secondary hover:bg-surface-elevated hover:text-text-primary'}`}>{vehiclesAllowed ? <Plus size={14}/> : <LockKeyhole size={13}/>}Ruta</button>}
                  {showNavigator && !navigatorVisible && <button type="button" onClick={() => setNavigatorCollapsed(false)} className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-base/90 px-2.5 text-xs font-bold text-text-secondary shadow-sm backdrop-blur transition-colors hover:bg-surface-elevated hover:text-text-primary" aria-label="Mostrar equipo en mapa"><PanelRightOpen size={14}/>Equipo</button>}
                  <button type="button" onClick={toggleFullscreen} className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-base/90 px-2.5 text-xs font-bold text-text-secondary shadow-sm backdrop-blur transition-colors hover:bg-surface-elevated hover:text-text-primary">
                    <Maximize size={14}/> Pantalla completa
                  </button>
                </div>
                <div className="space-y-1 rounded-lg border border-border bg-surface-base/90 px-2 py-1.5 text-[9px] font-bold uppercase tracking-wider text-text-secondary shadow-sm backdrop-blur">
                  <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-brand-primary ring-2 ring-brand-green/20" /> Online</div>
                  <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full bg-text-tertiary ring-2 ring-text-tertiary/20" /> Offline</div>
                  {historyEnabled && <div className="flex items-center gap-2"><div className="w-4 h-0 border-t-[3px] border-brand-green rounded-full" /> Trayectoria</div>}
                </div>
              </div>
            </div>

            <div className={`relative min-h-[420px] w-full flex-1 z-0 ${embedded ? '' : 'h-[clamp(500px,64vh,680px)]'}`}>
              {locationSelectionMode && (
                <div role="status" aria-live="polite" className="absolute top-16 left-1/2 z-[401] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-brand-green/50 bg-surface-elevated px-4 py-3 text-sm shadow-xl">
                  <MapPin size={18} className="shrink-0 text-brand-primary" />
                  <span className="font-medium text-text-primary">Hacé click en el mapa para ubicar el checkpoint</span>
                  <Button type="button" variant="secondary" size="compact" onClick={cancelLocationSelection}>Cancelar</Button>
                </div>
              )}
              <div ref={mapRef} className="absolute inset-0 z-0" style={{ cursor: locationSelectionMode ? 'crosshair' : 'grab' }} />
            </div>
            {embedded && <div className="absolute bottom-4 left-4 z-[400] w-[min(24rem,calc(100%-2rem))] rounded-xl border border-border bg-surface-base/95 px-3 py-2.5 shadow-lg backdrop-blur"><div className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-primary/10"><AlertTriangle size={16} className={(incidents || []).some((item) => item.severity === 'CRITICAL') ? 'text-danger' : 'text-brand-primary'} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-text-primary">Incidentes y alertas</p><p className="mt-0.5 text-[11px] text-text-secondary"><strong className="text-text-primary">{(incidents || []).filter((item) => ['OPEN', 'IN_PROGRESS'].includes(item.status)).length}</strong> abiertos <span className="mx-1 text-text-muted">·</span> <strong className="text-text-primary">{(incidents || []).filter((item) => item.severity === 'CRITICAL').length}</strong> críticas</p></div><button type="button" onClick={() => navigate(`/event/${eventId}/operations/incidents`)} className="shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-brand-primary hover:bg-brand-primary/10">Ver</button></div></div>}
            
            {historyEnabled && (
              <div className="p-3 bg-background border-t border-border text-xs font-medium text-text-secondary">
                Mostrando trayectoria generada con pings de las últimas <span className="font-bold text-text-primary">{HISTORY_WINDOW_HOURS} horas</span>.
              </div>
            )}
          </div>

          {/* Sidebar Tabs */}
          {navigatorVisible && <div className={`${embedded ? 'h-full' : 'h-[clamp(500px,64vh,680px)]'} flex min-h-[420px] flex-col overflow-hidden border-l border-border-subtle bg-surface`}>
            <div className="shrink-0 border-b border-border-subtle px-4 py-4">
              <div className="flex items-center justify-between gap-3"><div className="min-w-0"><h2 className="flex items-center gap-2 text-base font-bold text-text-primary"><Users size={18} />{activeTab === 'checkpoints' ? 'Checkpoints' : 'Equipo en mapa'}</h2>{activeTab === 'staff' && <p className="mt-1 text-[11px] text-text-muted">Mostrando {visibleStaff.length} de {viewLocations.length}</p>}</div><div className="flex shrink-0 items-center gap-1">{activeTab === 'staff' && <label className="mr-1 flex items-center gap-1.5 text-[11px] text-text-secondary">Sólo sin señal<button type="button" role="switch" aria-label="Mostrar sólo staff sin señal" aria-checked={onlyOffline} onClick={() => setOnlyOffline((value) => !value)} className={`relative h-5 w-9 rounded-full border transition ${onlyOffline ? 'border-brand-primary bg-brand-primary' : 'border-border bg-input-background'}`}><span className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all ${onlyOffline ? 'left-[18px]' : 'left-0.5'}`} /></button></label>}<button type="button" onClick={() => activeTab === 'checkpoints' ? closeCheckpointPanel() : setNavigatorCollapsed(true)} className="rounded-lg p-2 text-text-secondary hover:bg-surface-hover hover:text-text-primary" aria-label={activeTab === 'checkpoints' ? 'Cerrar checkpoints' : 'Replegar equipo'}>{activeTab === 'checkpoints' ? <X size={17} /> : <PanelRightClose size={17} />}</button></div></div>
              {activeTab === 'staff' && <label className="relative mt-4 block"><Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" /><input value={staffQuery} onChange={(event) => setStaffQuery(event.target.value)} placeholder="Buscar por nombre, rol o checkpoint..." className="h-12 w-full rounded-xl border border-border bg-input-background pl-10 pr-3 text-sm text-text-primary outline-none focus:border-brand-green" /></label>}
            </div>

            {loading || checkpointsStatus === 'loading' ? (
              <div className="p-8 flex justify-center"><PageLoader text="Preparando mapa…" detail="Ubicando puntos operativos y actividad reciente." variant="map" /></div>
            ) : checkpointsStatus === 'error' ? (
              <div className="p-4"><PageErrorBanner message="No pudimos verificar el acceso a checkpoints." onRetry={retryCheckpoints} /></div>
            ) : !checkpointsAllowed && activeTab === 'checkpoints' ? (
              <div className="p-4"><UpgradeCard compact title="Checkpoints" description="Definí puntos de control geográficos para supervisar la operación de tu evento." icon={Flag} /></div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                {checkpointError && activeTab === 'checkpoints' && <PageErrorBanner message={checkpointError} onRetry={() => fetchLocations(false, historyEnabled)} className="mb-3" />}
                <div className="flex flex-col gap-3">
                  {activeTab === 'staff' && visibleStaff.map((location) => {
                    const hasCoords = location.latitude != null && location.longitude != null;
                    return (
                    <div 
                      key={location.staff_id} 
                      onClick={() => focusStaff(location)}
                      className={`border-b border-border-subtle px-5 py-4 transition-colors last:border-b-0 ${selectedStaffId === location.staff_id ? 'bg-brand-primary/5' : 'bg-surface'} ${hasCoords ? 'cursor-pointer hover:bg-surface-hover' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="min-w-0"><div className="font-semibold text-text-primary truncate" title={location.full_name}>{location.full_name || 'Staff'}</div><div className="mt-0.5 text-xs text-text-secondary truncate">{location.role || 'Staff operativo'}</div></div>
                        <div className={`shrink-0 text-xs font-semibold ${location.location_status === 'active' ? 'text-brand-primary' : location.location_status === 'stale' ? 'text-warning' : 'text-text-secondary'}`}>{LOCATION_STATUS_LABELS[location.location_status] || 'Sin señal'}</div>
                      </div>
                        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-text-secondary"><span className="truncate"><MapPin size={13} className="mr-1 inline text-brand-primary" />{hasCoords ? formatCoords(location) : 'Sin ubicación registrada'}</span><div className="flex shrink-0 gap-1"><button type="button" aria-label={`Ver ${location.full_name || 'staff'} en mapa`} onClick={(event) => { event.stopPropagation(); focusStaff(location); }} disabled={!hasCoords} className="rounded-lg border border-border p-2 text-text-secondary hover:border-brand-green hover:text-brand-primary disabled:opacity-40"><Navigation size={15} /></button>{canReadLocations && <button type="button" aria-label={`Ver historial de ${location.full_name || 'staff'}`} onClick={(event) => { event.stopPropagation(); setSelectedStaffId(location.staff_id); setHistoryEnabled(true); focusStaff(location); }} className="rounded-lg border border-border p-2 text-text-secondary hover:border-brand-green hover:text-brand-primary"><Route size={15} /></button>}</div></div>
                      </div>
                  )})}

                  {activeTab === 'staff' && !visibleStaff.length && !loading && (
                    <EmptyState icon={Users} title="Sin staff" message="No hay staff activo con ubicación." compact />
                  )}

                  {activeTab === 'staff' && historyEnabled && !historyError && routePoints.length === 0 && (
                    <EmptyState icon={Route} title="Sin historial disponible" message="Todavía no hay recorridos registrados en las últimas horas." compact />
                  )}

                  {checkpointsAllowed && activeTab === 'checkpoints' && checkpoints.map((c) => {
                    const staffInside = getStaffInsideCheckpoint(c);
                    const activityCount = staffInside.length;
                    const checkpointRoutes = routes.filter((route) => (route.checkpoint_items || route.checkpoints || []).some((item) => String(item.id || item.checkpoint_id) === String(c.id)));
                    return (
                      <div key={c.id} onClick={() => focusCheckpoint(c)} className={`p-4 bg-background border rounded-xl relative overflow-hidden group cursor-pointer hover:border-brand-green hover:shadow-sm ${selectedCheckpointId === c.id ? 'border-brand-green ring-1 ring-brand-green/40' : 'border-border'}`}>
                        <div className="absolute top-0 bottom-0 left-0 w-1 bg-brand-primary" />
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="min-w-0">
                            <div className="font-bold text-text-primary truncate" title={c.name}>{c.name}</div>
                            <div className="text-xs text-text-secondary mt-0.5">Radio: <span className="font-semibold">{c.radius}m</span></div>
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
                          {checkpointRoutes.length > 0 && <span className="mt-1 text-[11px] text-text-secondary">Rutas: {checkpointRoutes.map((route) => route.name).join(', ')}</span>}
                          {resolvedNavigatorMode === 'checkpoints' && <Button type="button" variant="ghost" size="compact" className="mt-2 self-start" onClick={(event) => { event.stopPropagation(); navigate(`/event/${eventId}/operations/map?checkpoint=${c.id}`); }}><MapPin size={13} /> Ver en mapa</Button>}
                        </div>
                      </div>
                    )
                  })}

                  {checkpointsAllowed && activeTab === 'checkpoints' && checkpoints.length === 0 && (
                    <EmptyState icon={Flag} title="Sin checkpoints" message="Todavía no hay checkpoints configurados para este evento." compact />
                  )}
                </div>
              </div>
            )}
          </div>}
        </div>
        <CheckpointEditorDialog
          checkpoint={editor}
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
