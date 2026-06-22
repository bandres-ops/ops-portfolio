import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import L from 'leaflet';
import { MapPin, RefreshCw, Wifi, WifiOff, Clock3, Users, Navigation, Route } from 'lucide-react';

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

export default function OperationalMapPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const socketRef = useRef(null);
  const didFitRef = useRef(false);

  const [locations, setLocations] = useState([]);
  const [routePoints, setRoutePoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [historyEnabled, setHistoryEnabled] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const fetchLocations = async (showSpinner = true, includeHistory = historyEnabled) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const requests = [api.get(`/api/events/${eventId}/locations`)];
      if (includeHistory) {
        requests.push(
          api.get(`/api/events/${eventId}/locations`, {
            params: { history: 'true', hours: HISTORY_WINDOW_HOURS },
          })
        );
      }

      const [latestRes, historyRes] = await Promise.all(requests);
      const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
      setLocations(nextLocations);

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
      const message = err.response?.data?.error?.message || 'No se pudieron cargar las ubicaciones.';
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

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('staff:locations-update');
      socket.disconnect();
    };
  }, [eventId, historyEnabled]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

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

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      zoomControl: false,
      preferCanvas: true,
    }).setView(DEFAULT_CENTER, 4);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const markers = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markerLayerRef.current = markers;
    routeLayerRef.current = routes;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !markerLayer || !routeLayer) return;

    markerLayer.clearLayers();
    routeLayer.clearLayers();

    const points = viewLocations.filter((location) => location.latitude != null && location.longitude != null);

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
      if (points.length === 1) {
        map.setView([points[0].latitude, points[0].longitude], 15);
      } else {
        map.fitBounds(bounds.pad(0.18), { animate: true });
      }
      didFitRef.current = true;
    }
  }, [historyEnabled, routeGroups, viewLocations]);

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
              className={`toggle-pill ${historyEnabled ? 'active' : ''}`}
              onClick={() => setHistoryEnabled((value) => !value)}
              aria-pressed={historyEnabled}
            >
              <Route size={14} />
              {historyEnabled ? 'Trayecto histórico activo' : 'Activar trayecto histórico'}
            </button>
            <button className="btn-secondary" onClick={() => fetchLocations(false)} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
              {refreshing ? 'Actualizando' : 'Actualizar'}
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
            <Navigation size={18} />
            <div>
              <div className="map-stat-value">{withoutPosition}</div>
              <div className="map-stat-label">Sin posición</div>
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
                <span><i className="legend-dot online" /> Online</span>
                <span><i className="legend-dot offline" /> Offline</span>
                {historyEnabled && <span><i className="legend-line" /> Trayectoria</span>}
              </div>
            </div>

            <div className="live-map-shell">
              <div ref={mapRef} className="live-map" />
              {!loading && !viewLocations.some((location) => location.latitude != null && location.longitude != null) && (
                <div className="map-empty-overlay">
                  Todavía no hay ubicaciones reportadas.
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
            <div className="map-sidebar-header">
              <div>
                <h2 className="section-title">Staff activo</h2>
                <p className="section-subtitle">Nombre, estado y última posición conocida.</p>
              </div>
              <span className="sidebar-counter">{viewLocations.length}</span>
            </div>

            {loading ? (
              <div className="loading-state">Cargando mapa operativo...</div>
            ) : (
              <div className="map-staff-list">
                {viewLocations.map((location) => (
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

                {!viewLocations.length && !loading && (
                  <div className="empty-state">
                    No hay staff activo con acceso a ubicación.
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
