import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import L from 'leaflet';
import { MapPin, RefreshCw, Wifi, WifiOff, Clock3, Users, Navigation, Route, Flag, Trash2, Edit3, Maximize } from 'lucide-react';

import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { createEventSocket } from '../services/socket';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';

import 'leaflet/dist/leaflet.css';
import './OperationalMapPage.css';

const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const HISTORY_WINDOW_HOURS = 4;
const DEFAULT_CENTER = [-34.6037, -58.3816];

const normalizeLocation = (item) => {
  const latitude = item.latitude == null ? null : Number(item.latitude);
  const longitude = item.longitude == null ? null : Number(item.longitude);
  const lastSeen = item.last_seen_at || item.timestamp || item.last_active || null;
  const onlineFromServer = typeof item.is_online === 'boolean' ? item.is_online : null;

  return {
    id: item.id || item.staff_id,
    staff_id: item.staff_id,
    full_name: item.full_name,
    email: item.email,
    role: item.role,
    staff_status: item.staff_status || 'active',
    latitude,
    longitude,
    accuracy: item.accuracy == null ? null : Number(item.accuracy),
    timestamp: item.timestamp || null,
    last_seen_at: lastSeen,
    is_online: onlineFromServer ?? Boolean(lastSeen && Date.now() - new Date(lastSeen).getTime() <= ONLINE_WINDOW_MS),
  };
};

const formatTime = (value) => {
  if (!value) return 'Sin posición';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin posición';

  const diff = Date.now() - date.getTime();
  if (diff < 60 * 1000) return 'Hace segundos';
  if (diff < 60 * 60 * 1000) return `Hace ${Math.max(1, Math.round(diff / (60 * 1000)))} min`;
  return date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
};

const formatCoords = (location) => {
  if (location.latitude == null || location.longitude == null) return 'Sin coordenadas';
  return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
};

const parseTimestamp = (value) => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
};

const buildLatestLocations = (items) => {
  const latest = new Map();

  items.forEach((item) => {
    const current = normalizeLocation(item);
    const existing = latest.get(current.staff_id);
    if (!existing || parseTimestamp(current.timestamp || current.last_seen_at) > parseTimestamp(existing.timestamp || existing.last_seen_at)) {
      latest.set(current.staff_id, current);
    }
  });

  return Array.from(latest.values());
};

const groupHistoryByStaff = (items) => {
  const grouped = new Map();

  items.forEach((item) => {
    const current = normalizeLocation(item);
    if (!grouped.has(current.staff_id)) grouped.set(current.staff_id, []);
    grouped.get(current.staff_id).push(current);
  });

  return Array.from(grouped.entries()).map(([staffId, points]) => {
    const ordered = [...points].sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
    return { staffId, points: ordered, latest: ordered[ordered.length - 1] };
  });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const buildPopupHtml = (location) => {
  const positionText = location.latitude == null || location.longitude == null
    ? 'Sin posición todavía'
    : `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;

  return `
    <div style="min-width: 180px">
      <div style="font-weight: 700; margin-bottom: 4px;">${escapeHtml(location.full_name)}</div>
      <div style="font-size: 12px; color: #475569; margin-bottom: 6px;">${escapeHtml(location.role || 'staff')}</div>
      <div style="font-size: 12px; color: #0f172a; margin-bottom: 2px;">${positionText}</div>
      <div style="font-size: 12px; color: #475569;">Actualizado ${formatTime(location.last_seen_at)}</div>
    </div>
  `;
};

const buildCheckpointPopupHtml = (checkpoint) => {
  return `
    <div style="min-width: 150px; text-align: center;">
      <div style="font-weight: 700; color: #b45309; margin-bottom: 4px;">${escapeHtml(checkpoint.name)}</div>
      <div style="font-size: 12px; color: #475569;">Radio: ${checkpoint.radius}m</div>
    </div>
  `;
};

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
          return next; // idealmente deberiamos inyectarlo si es nuevo y tenemos sus datos, pero el frontend no tiene el nombre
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
        toast.success(`📍 ${alert.staffName || 'Staff'} ingresó a ${alert.checkpointName}`);
      } else if (alert.type === 'exit') {
        toast.info(`🏃 ${alert.staffName || 'Staff'} salió de ${alert.checkpointName}`);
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
      const marker = L.circleMarker([location.latitude, location.longitude], {
        radius: historyEnabled ? 9 : 9,
        color: location.is_online ? '#0f766e' : '#64748b',
        weight: 2,
        fillColor: location.is_online ? '#14b8a6' : '#94a3b8',
        fillOpacity: 0.9,
      });

      marker.bindPopup(buildPopupHtml(location), {
        closeButton: false,
        maxWidth: 260,
        className: 'live-map-popup',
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
    <div className="layout">
      <Sidebar eventId={eventId} />
      <main className="main-content operational-map-page">
        <div className="page-header">
          <div>
            <h1 className="page-title">Mapa operativo</h1>
            <p className="page-subtitle">Seguimiento en tiempo real del staff activo del evento.</p>
          </div>
          <div className="map-header-actions">
            <span className={`connection-pill ${connected ? 'connected' : 'disconnected'}`}>
              {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              {connected ? 'En vivo' : 'Reconectando'}
            </span>
            <button
              className={`toggle-pill ${isEditingCheckpoints ? 'active editing' : ''}`}
              onClick={() => setIsEditingCheckpoints(!isEditingCheckpoints)}
              style={isEditingCheckpoints ? { backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fcd34d' } : {}}
            >
              <Flag size={14} />
              {isEditingCheckpoints ? 'Click en mapa para añadir' : 'Gestionar Checkpoints'}
            </button>
            <button
              className={`toggle-pill ${historyEnabled ? 'active' : ''}`}
              onClick={() => setHistoryEnabled((value) => !value)}
              aria-pressed={historyEnabled}
            >
              <Route size={14} />
              {historyEnabled ? 'Trayecto histórico activo' : 'Activar trayecto histórico'}
            </button>
            <button className="btn-secondary" onClick={() => fetchLocations(false)} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <PageErrorBanner
          message={error}
          onRetry={() => fetchLocations(true, historyEnabled)}
        />

        <div className="map-stats">
          <div className="map-stat-card card">
            <Users size={18} />
            <div>
              <div className="map-stat-value">{activeCount}</div>
              <div className="map-stat-label">Staff activos</div>
            </div>
          </div>
          <div className="map-stat-card card">
            <MapPin size={18} />
            <div>
              <div className="map-stat-value">{onlineCount}</div>
              <div className="map-stat-label">En línea</div>
            </div>
          </div>
          <div className="map-stat-card card">
            <Clock3 size={18} />
            <div>
              <div className="map-stat-value">{formatTime(lastUpdate)}</div>
              <div className="map-stat-label">Última actualización</div>
            </div>
          </div>
          <div className="map-stat-card card">
            <Flag size={18} />
            <div>
              <div className="map-stat-value">{checkpoints.length}</div>
              <div className="map-stat-label">Puntos de control</div>
            </div>
          </div>
        </div>

        <div className="map-layout">
          <section className="card map-canvas-card">
            <div className="map-canvas-header">
              <div>
                <h2 className="section-title">Cobertura en vivo</h2>
                <p className="section-subtitle">
                  {historyEnabled
                    ? `Mostrando trayecto histórico de las últimas ${HISTORY_WINDOW_HOURS} horas y la última posición de cada staff.`
                    : 'Los pines se actualizan automáticamente cuando llega una nueva ubicación.'}
                </p>
              </div>
              <div className="map-legend">
                <button onClick={toggleFullscreen} style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #e2e8f0', background: 'white', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '12px' }}>
                  <Maximize size={12}/> Pantalla Completa
                </button>
                <span><i className="legend-dot online" /> Online</span>
                <span><i className="legend-dot offline" /> Offline</span>
                {historyEnabled && <span><i className="legend-line" /> Trayectoria</span>}
              </div>
            </div>

            <div className="live-map-shell">
              <div ref={mapRef} className="live-map" style={{ cursor: isEditingCheckpoints ? 'crosshair' : 'grab' }} />
              {!loading && !viewLocations.some((location) => location.latitude != null && location.longitude != null) && checkpoints.length === 0 && (
                <div className="map-empty-overlay" style={{ pointerEvents: 'none' }}>
                  Todavía no hay ubicaciones ni puntos de control.
                </div>
              )}
            </div>
            {historyEnabled && (
              <div className="history-note">
                El trayecto se arma con los pings recibidos en las últimas {HISTORY_WINDOW_HOURS} horas.
              </div>
            )}
          </section>

          <aside className="card map-sidebar-card">
            <div className="map-sidebar-tabs" style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', marginBottom: '16px' }}>
              <button 
                onClick={() => setActiveTab('staff')}
                style={{ flex: 1, padding: '12px', background: 'none', border: 'none', borderBottom: activeTab === 'staff' ? '2px solid #0f766e' : '2px solid transparent', fontWeight: activeTab === 'staff' ? '600' : '400', cursor: 'pointer', color: activeTab === 'staff' ? '#0f766e' : '#64748b' }}
              >
                Staff Activo
              </button>
              <button 
                onClick={() => setActiveTab('checkpoints')}
                style={{ flex: 1, padding: '12px', background: 'none', border: 'none', borderBottom: activeTab === 'checkpoints' ? '2px solid #0f766e' : '2px solid transparent', fontWeight: activeTab === 'checkpoints' ? '600' : '400', cursor: 'pointer', color: activeTab === 'checkpoints' ? '#0f766e' : '#64748b' }}
              >
                Checkpoints
              </button>
            </div>

            {loading ? (
              <div className="loading-state">Cargando datos...</div>
            ) : (
              <div className="map-staff-list">
                {activeTab === 'staff' && viewLocations.map((location) => (
                  <article key={location.staff_id} className="staff-location-card">
                    <div className="staff-location-head">
                      <div>
                        <div className="staff-location-name">{location.full_name}</div>
                        <div className="staff-location-role">{location.role || 'staff'}</div>
                      </div>
                      <span className={`location-badge ${location.is_online ? 'online' : 'offline'}`}>
                        {location.is_online ? 'Online' : 'Offline'}
                      </span>
                    </div>

                    <div className="staff-location-meta">
                      <span>{formatCoords(location)}</span>
                      <span>{formatTime(location.last_seen_at)}</span>
                    </div>

                    <div className="staff-location-footer">
                      <span>{location.email}</span>
                      <span>{location.latitude == null || location.longitude == null ? 'Sin pin' : 'Última posición'}</span>
                    </div>
                  </article>
                ))}

                {activeTab === 'staff' && !viewLocations.length && !loading && (
                  <div className="empty-state">
                    No hay staff activo con acceso a ubicación.
                  </div>
                )}

                {activeTab === 'checkpoints' && checkpoints.map((c) => {
                  const staffInside = getStaffInsideCheckpoint(c);
                  return (
                    <article key={c.id} className="staff-location-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                      <div className="staff-location-head">
                        <div>
                          <div className="staff-location-name">{c.name}</div>
                          <div className="staff-location-role">Radio: {c.radius}m</div>
                        </div>
                        <button onClick={() => deleteCheckpoint(c.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}>
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className="staff-location-meta" style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ color: '#0f766e', fontWeight: 600 }}>Staff adentro ahora: {staffInside.length}</span>
                        {staffInside.length > 0 && (
                          <span style={{ fontSize: '11px', color: '#64748b' }}>
                            {staffInside.map(s => s.full_name).join(', ')}
                          </span>
                        )}
                      </div>
                    </article>
                  )
                })}

                {activeTab === 'checkpoints' && checkpoints.length === 0 && (
                  <div className="empty-state">
                    No hay puntos de control creados.
                    <br/><br/>
                    <button className="btn-secondary" onClick={() => setIsEditingCheckpoints(true)}>
                      Crear Checkpoint
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
