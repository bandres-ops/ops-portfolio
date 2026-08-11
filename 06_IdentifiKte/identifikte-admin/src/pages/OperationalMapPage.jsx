import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { MapPin, RefreshCw, Wifi, WifiOff, Clock3, Users, Navigation, Route, Flag, Trash2, Edit3, Maximize } from 'lucide-react';

import { EmptyState } from '../components/ui/EmptyState';

import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Loader } from '../components/ui/Loader';
import { MapSearch } from '../components/ui/MapSearch';


import 'leaflet/dist/leaflet.css';
import {
  ONLINE_WINDOW_MS,
  HISTORY_WINDOW_HOURS,
  DEFAULT_CENTER,
  normalizeLocation,
  formatTime,
  formatCoords,
  buildLatestLocations,
  groupHistoryByStaff,
  buildPopupHtml,
  buildCheckpointPopupHtml,
} from '../utils/mapUtils';

export default function OperationalMapPage() {
  const { eventId } = useParams();
  const toast = useToast();
  
  // Refs para el mapa
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const checkpointLayerRef = useRef(null);
  const socketRef = useRef(null);
  const didFitRef = useRef(false);

  // Estados
  const [locations, setLocations] = useState([]);
  const [routePoints, setRoutePoints] = useState([]);
  const [checkpoints, setCheckpoints] = useState([]);
  const [isEditingCheckpoints, setIsEditingCheckpoints] = useState(false);
  const [activeTab, setActiveTab] = useState('staff'); // 'staff' | 'checkpoints'
  const isEditingRef = useRef(isEditingCheckpoints);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [historyEnabled, setHistoryEnabled] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Mantener ref actualizada para el listener del mapa
  useEffect(() => {
    isEditingRef.current = isEditingCheckpoints;
  }, [isEditingCheckpoints]);

  const handleMapSearch = useCallback((lat, lon) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lon], 14, {
        animate: true,
        duration: 1.5
      });
    }
  }, []);

  const fetchLocations = async (showSpinner = true, includeHistory = historyEnabled) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const requests = [
        api.get(`/api/events/${eventId}/locations`),
        api.get(`/api/events/${eventId}/settings/checkpoints`)
      ];
      
      if (includeHistory) {
        requests.push(
          api.get(`/api/events/${eventId}/locations`, {
            params: { history: 'true', hours: HISTORY_WINDOW_HOURS },
          })
        );
      }

      const [latestRes, checkpointsRes, historyRes] = await Promise.all(requests);
      
      const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
      setLocations(nextLocations);
      
      const loadedCheckpoints = checkpointsRes.data?.data?.checkpoints || [];
      setCheckpoints(loadedCheckpoints);

      if (includeHistory) {
        const nextRoutePoints = historyRes ? (historyRes.data.data.locations || []).map(normalizeLocation) : [];
        setRoutePoints(nextRoutePoints);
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
  }, [eventId, historyEnabled, toast]);

  useEffect(() => {
    const socket = createEventSocket(eventId);
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    
    // Escuchar actualizaciones de ubicacion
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
            ? {
                ...item,
                ...normalized,
                full_name: item.full_name,
                email: item.email,
                role: item.role,
                staff_status: item.staff_status,
              }
            : item
        ));

        if (!prev.some((item) => item.staff_id === payload.staffId)) {
          return next; 
        }
        return next;
      });

      if (historyEnabled) {
        setRoutePoints((prev) => [
          ...prev,
          normalized,
        ]);
      }
    });

    // Escuchar alertas de Geofencing desde el backend
    socket.on('geofence:alert', (alert) => {
      if (alert.type === 'enter') {
        toast.success(`ðŸ“ ${alert.staffName || 'Staff'} ingresó a ${alert.checkpointName}`);
      } else if (alert.type === 'exit') {
        toast.info(`ðŸƒ ${alert.staffName || 'Staff'} salió de ${alert.checkpointName}`);
      }
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('staff:locations-update');
      socket.off('geofence:alert');
      socket.disconnect();
    };
  }, [eventId, historyEnabled, toast]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const saveCheckpoints = async (newCheckpoints) => {
    try {
      await api.patch(`/api/events/${eventId}/settings/checkpoints`, {
        checkpoints: newCheckpoints
      });
      setCheckpoints(newCheckpoints);
      toast.success('Checkpoints guardados exitosamente');
    } catch (err) {
      toast.error('Error guardando checkpoints');
    }
  };

  const handleMapClick = useCallback((e) => {
    if (!isEditingRef.current) return;
    
    const name = window.prompt('Ingresa el nombre del punto de control:');
    if (!name) return;
    
    const radiusStr = window.prompt('Ingresa el radio de alerta en metros:', '50');
    const radius = Number(radiusStr) || 50;

    const newCheckpoint = {
      id: crypto.randomUUID(),
      name,
      lat: e.latlng.lat,
      lng: e.latlng.lng,
      radius
    };

    setCheckpoints(prev => {
      const next = [...prev, newCheckpoint];
      saveCheckpoints(next);
      return next; // optimistic update
    });
  }, [eventId]);

  const deleteCheckpoint = (id) => {
    if (!window.confirm('¿Eliminar este punto de control?')) return;
    const next = checkpoints.filter(c => c.id !== id);
    saveCheckpoints(next);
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
    return locations
      .map((location) => {
        const lastSeen = location.last_seen_at || location.timestamp || null;
        const isOnline = lastSeen
          ? nowTick - new Date(lastSeen).getTime() <= ONLINE_WINDOW_MS
          : false;
        return { ...location, is_online: isOnline };
      })
      .sort((a, b) => {
        if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
        return (a.full_name || '').localeCompare(b.full_name || '', 'es');
      });
  }, [locations, nowTick]);

  const routeGroups = useMemo(() => {
    if (!historyEnabled) return [];
    return groupHistoryByStaff(routePoints);
  }, [historyEnabled, routePoints]);

  const activeCount = viewLocations.length;
  const onlineCount = viewLocations.filter((location) => location.is_online).length;
  const withoutPosition = viewLocations.filter((location) => location.latitude == null || location.longitude == null).length;
  const lastUpdate = viewLocations.reduce((latest, location) => {
    const candidate = location.last_seen_at || location.timestamp;
    if (!candidate) return latest;
    if (!latest) return candidate;
    return new Date(candidate).getTime() > new Date(latest).getTime() ? candidate : latest;
  }, null);

  // Inicializar Mapa
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    // Se asegura de que todas las interacciones esten habilitadas por defecto
    const map = L.map(mapRef.current, {
      zoomControl: false,
      preferCanvas: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      dragging: true,
      touchZoom: true,
    }).setView(DEFAULT_CENTER, 4);

    // Tiles estilo Google Maps / Profesional (Carto Voyager)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const markers = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);
    const checks = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markerLayerRef.current = markers;
    routeLayerRef.current = routes;
    checkpointLayerRef.current = checks;

    map.on('click', (e) => handleMapClick(e));

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      routeLayerRef.current = null;
      checkpointLayerRef.current = null;
    };
  }, [handleMapClick]);

  // Renderizar Capas
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    const routeLayer = routeLayerRef.current;
    const checkpointLayer = checkpointLayerRef.current;
    if (!map || !markerLayer || !routeLayer || !checkpointLayer) return;

    markerLayer.clearLayers();
    routeLayer.clearLayers();
    checkpointLayer.clearLayers();

    // Dibujar Checkpoints
    checkpoints.forEach(c => {
      // Circulo de radio
      L.circle([c.lat, c.lng], {
        color: '#d97706', // amber-600
        fillColor: '#f59e0b', // amber-500
        fillOpacity: 0.2,
        weight: 2,
        radius: c.radius || 50
      }).addTo(checkpointLayer)
      .bindPopup(buildCheckpointPopupHtml(c), { closeButton: false });

      // Marcador central
      L.circleMarker([c.lat, c.lng], {
        radius: 5,
        color: '#b45309',
        fillColor: '#d97706',
        fillOpacity: 1,
        weight: 1
      }).addTo(checkpointLayer);
    });

    const points = viewLocations.filter((location) => location.latitude != null && location.longitude != null);

    // Dibujar Historial
    if (historyEnabled) {
      routeGroups.forEach((group) => {
        const routeColor = group.latest?.is_online ? '#2563eb' : '#64748b';
        const routePath = group.points.map((point) => [point.latitude, point.longitude]);

        if (routePath.length > 1) {
          L.polyline(routePath, {
            color: routeColor,
            weight: 3.5,
            opacity: 0.85,
          }).addTo(routeLayer);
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

    // Dibujar Staff
    points.forEach((location) => {
      // Circulo de precision (Accuracy)
      if (location.accuracy && location.accuracy <= 500) { // Limitar circulos ridiculamente grandes
        L.circle([location.latitude, location.longitude], {
          radius: location.accuracy,
          color: location.is_online ? '#14b8a6' : '#94a3b8',
          weight: 1,
          fillColor: location.is_online ? '#14b8a6' : '#94a3b8',
          fillOpacity: 0.15,
        }).addTo(markerLayer);
      }

      // Colores por rol
      const roleColor = location.role === 'coordinator' ? '#ef4444' : location.role === 'lead' ? '#f59e0b' : '#3b82f6';
      const bgColor = location.is_online ? roleColor : '#64748b';
      const opacityClass = location.is_online ? '' : 'opacity: 0.6; filter: grayscale(1);';
      const initials = (location.full_name || '??').substring(0, 2).toUpperCase();

      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="background-color: ${bgColor}; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 11px; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3); ${opacityClass}">${initials}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const marker = L.marker([location.latitude, location.longitude], { icon });

      marker.bindPopup(buildPopupHtml(location), {
        closeButton: false,
        maxWidth: 260,
        className: 'rounded-xl overflow-hidden shadow-xl border-0 font-sans',
      });

      markerLayer.addLayer(marker);
    });

    if (!didFitRef.current && points.length > 0) {
      const bounds = L.latLngBounds(points.map((location) => [location.latitude, location.longitude]));
      if (checkpoints.length > 0) {
        checkpoints.forEach(c => bounds.extend([c.lat, c.lng]));
      }
      if (points.length === 1 && checkpoints.length === 0) {
        map.setView([points[0].latitude, points[0].longitude], 15);
      } else {
        map.fitBounds(bounds.pad(0.18), { animate: true });
      }
      didFitRef.current = true;
    }
  }, [historyEnabled, routeGroups, viewLocations, checkpoints]);

  const getStaffInsideCheckpoint = (checkpoint) => {
    // Calcular distancia basica en UI para mostrar cantidad de personas dentro actualmente
    const R = 6371e3; // meters
    const rad = Math.PI / 180;
    return viewLocations.filter(loc => {
      if (!loc.latitude || !loc.longitude) return false;
      const dLat = (loc.latitude - checkpoint.lat) * rad;
      const dLon = (loc.longitude - checkpoint.lng) * rad;
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(checkpoint.lat * rad) * Math.cos(loc.latitude * rad) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = R * c;
      return distance <= (checkpoint.radius || 50);
    });
  };

  return (
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        
        {/* Header */}
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6 mb-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Mapa operativo</h1>
            <p className="text-text-secondary mt-1">Seguimiento en tiempo real del staff activo del evento.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tracking-wide border ${connected ? 'bg-semantic-success/10 text-semantic-success border-semantic-success/20' : 'bg-brand-green/10 text-brand-green border-brand-green/20'}`}>
              {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              {connected ? 'En vivo' : 'Reconectando'}
            </span>
            <button
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${isEditingCheckpoints ? 'bg-semantic-warning/10 text-semantic-warning border-semantic-warning/30' : 'bg-surface-overlay text-text-secondary border-border-default hover:bg-surface-elevated hover:text-brand-green hover:border-brand-green/30'}`}
              onClick={() => setIsEditingCheckpoints(!isEditingCheckpoints)}
            >
              <Flag size={14} />
              {isEditingCheckpoints ? 'Click en mapa para añadir' : 'Gestionar Checkpoints'}
            </button>
            <button
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${historyEnabled ? 'bg-brand-green/10 text-brand-green border-brand-green/30' : 'bg-surface-overlay text-text-secondary border-border-default hover:bg-surface-elevated hover:text-brand-green hover:border-brand-green/30'}`}
              onClick={() => setHistoryEnabled((value) => !value)}
            >
              <Route size={14} />
              {historyEnabled ? 'Trayecto histórico activo' : 'Activar trayecto histórico'}
            </button>
            <Button variant="secondary" size="compact" onClick={() => fetchLocations(false)} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            </Button>
          </div>
        </div>

        <PageErrorBanner message={error} onRetry={() => fetchLocations(true, historyEnabled)} />

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          <Card className="flex items-center gap-4 p-6 hover:-translate-y-0.5 transition-transform duration-base border border-border-default bg-surface-base">
            <div className="w-12 h-12 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
              <Users size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-2xl font-black text-text-primary leading-tight truncate">{activeCount}</div>
              <div className="text-sm font-bold text-text-secondary truncate">Staff activos</div>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-6 hover:-translate-y-0.5 transition-transform duration-base border border-border-default bg-surface-base">
            <div className="w-12 h-12 rounded-xl bg-semantic-success/10 text-semantic-success flex items-center justify-center shrink-0">
              <MapPin size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-2xl font-black text-text-primary leading-tight truncate">{onlineCount}</div>
              <div className="text-sm font-bold text-text-secondary truncate">En línea</div>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-6 hover:-translate-y-0.5 transition-transform duration-base border border-border-default bg-surface-base">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
              <Clock3 size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-lg font-black text-text-primary leading-tight truncate">{formatTime(lastUpdate)}</div>
              <div className="text-sm font-bold text-text-secondary truncate">Última actualización</div>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-6 hover:-translate-y-0.5 transition-transform duration-base border border-border-default bg-surface-base">
            <div className="w-12 h-12 rounded-xl bg-semantic-warning/10 text-semantic-warning flex items-center justify-center shrink-0">
              <Flag size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-2xl font-black text-text-primary leading-tight truncate">{checkpoints.length}</div>
              <div className="text-sm font-bold text-text-secondary truncate">Puntos de control</div>
            </div>
          </Card>
        </div>

        {/* Map Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.75fr_0.95fr] gap-6 items-start">
          
          {/* Map Canvas */}
          <Card className="flex flex-col h-full bg-surface-elevated p-6 lg:p-8">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-bold text-text-primary">Cobertura en vivo</h2>
                <p className="text-sm text-text-secondary mt-1 max-w-lg">
                  {historyEnabled
                    ? `Mostrando trayecto histórico de las últimas ${HISTORY_WINDOW_HOURS} horas y la última posición de cada staff.`
                    : 'Los pines se actualizan automáticamente cuando llega una nueva ubicación.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-text-secondary bg-surface-input px-3 py-2 rounded-xl border border-border-default">
                <MapSearch onSelectLocation={handleMapSearch} />
                <button onClick={toggleFullscreen} className="flex items-center gap-1.5 px-2 py-1 rounded bg-surface-overlay border border-border-default hover:bg-surface-elevated transition-colors">
                  <Maximize size={12}/> Pantalla Completa
                </button>
                <span className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-teal-500 ring-2 ring-teal-500/20" /> Online
                </span>
                <span className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-text-tertiary ring-2 ring-text-tertiary/20" /> Offline
                </span>
                {historyEnabled && (
                  <span className="flex items-center gap-1.5">
                    <div className="w-4 h-0 border-t-[3px] border-blue-600 rounded-full" /> Trayectoria
                  </span>
                )}
              </div>
            </div>

            <div className="relative min-h-[620px] rounded-2xl overflow-hidden border border-border-strong bg-surface-base z-0">
              <div ref={mapRef} className="absolute inset-0 z-0" style={{ cursor: isEditingCheckpoints ? 'crosshair' : 'grab' }} />
            </div>

            {historyEnabled && (
              <div className="mt-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-sm">
                El trayecto se arma con los pings recibidos en las últimas {HISTORY_WINDOW_HOURS} horas.
              </div>
            )}
          </Card>

          {/* Sidebar */}
          <Card className="flex flex-col max-h-[850px] overflow-hidden bg-surface-elevated p-6 lg:p-8">
            <div className="flex border-b border-border-default mb-4">
              <button 
                onClick={() => setActiveTab('staff')}
                className={`flex-1 p-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'staff' ? 'text-brand-green border-brand-green' : 'text-text-secondary border-transparent hover:text-text-primary'}`}
              >
                Staff Activo
              </button>
              <button 
                onClick={() => setActiveTab('checkpoints')}
                className={`flex-1 p-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'checkpoints' ? 'text-brand-green border-brand-green' : 'text-text-secondary border-transparent hover:text-text-primary'}`}
              >
                Checkpoints
              </button>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center h-48 text-text-tertiary">
                <Loader className="w-8 h-8 mb-4" />
                <p>Cargando datos...</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 overflow-y-auto pr-1">
                {activeTab === 'staff' && viewLocations.map((location) => {
                  const hasCoords = location.latitude != null && location.longitude != null;
                  return (
                  <div 
                    key={location.staff_id} 
                    onClick={() => {
                      if (hasCoords && mapInstanceRef.current) {
                        mapInstanceRef.current.flyTo([location.latitude, location.longitude], 17, { animate: true, duration: 1.5 });
                        window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll up on mobile
                      }
                    }}
                    className={`p-3.5 bg-surface-base border border-border-default rounded-xl shadow-sm transition-colors ${hasCoords ? 'cursor-pointer hover:border-brand-green hover:bg-surface-overlay' : 'hover:border-border-strong'}`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="min-w-0">
                        <div className="font-bold text-text-primary truncate" title={location.full_name}>{location.full_name}</div>
                        <div className="text-xs text-text-secondary capitalize truncate">{location.role || 'staff'}</div>
                      </div>
                      <Badge variant={location.is_online ? 'success' : 'default'} className="shrink-0">
                        {location.is_online ? 'Online' : 'Offline'}
                      </Badge>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-text-secondary mb-2.5">
                      <span className="font-mono bg-surface-input px-1.5 py-0.5 rounded border border-border-strong">{formatCoords(location)}</span>
                      <span>{formatTime(location.last_seen_at)}</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-border-default text-xs text-text-secondary">
                      <span className="truncate" title={location.email}>{location.email}</span>
                      <span className="shrink-0 font-medium">{location.latitude == null || location.longitude == null ? 'Sin pin' : 'Última posición'}</span>
                    </div>
                  </div>
                )})}

                {activeTab === 'staff' && !viewLocations.length && !loading && (
                  <div className="p-8 text-center text-text-secondary bg-surface-base rounded-xl border border-dashed border-border-default">
                    No hay staff activo con acceso a ubicación.
                  </div>
                )}

                {activeTab === 'checkpoints' && checkpoints.map((c) => {
                  const staffInside = getStaffInsideCheckpoint(c);
                  return (
                    <div key={c.id} className="p-3.5 bg-surface-base border border-border-default border-l-4 border-l-semantic-warning rounded-xl shadow-sm hover:border-border-strong transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-text-primary truncate" title={c.name}>{c.name}</div>
                          <div className="text-xs text-text-secondary mt-0.5">Radio: {c.radius}m</div>
                        </div>
                        <button 
                          onClick={() => deleteCheckpoint(c.id)} 
                          className="p-1.5 text-text-tertiary hover:text-semantic-error hover:bg-semantic-error/10 rounded-md transition-colors shrink-0"
                          title="Eliminar checkpoint"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="mt-3 flex flex-col gap-1 text-sm">
                        <span className="font-bold text-brand-green">Staff adentro ahora: {staffInside.length}</span>
                        {staffInside.length > 0 && (
                          <span className="text-[11px] text-text-secondary leading-tight">
                            {staffInside.map(s => s.full_name).join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}

                {activeTab === 'checkpoints' && checkpoints.length === 0 && (
                  <div className="p-8 flex flex-col items-center justify-center text-center text-text-secondary bg-surface-base rounded-xl border border-dashed border-border-default">
                    <Flag size={24} className="mb-3 text-text-tertiary" />
                    <EmptyState icon={MapPin} title="Sin puntos de control" message="Crea un punto de control para visualizar su ubicación." />
                    <Button variant="secondary" onClick={() => setIsEditingCheckpoints(true)}>
                      Crear Checkpoint
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}

