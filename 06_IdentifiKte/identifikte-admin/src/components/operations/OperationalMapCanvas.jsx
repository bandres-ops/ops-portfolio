import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../../services/cartoBasemaps';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { Button } from '../ui/Button';
import { watchUserMapInteraction } from '../../hooks/useMapViewport';
import 'leaflet/dist/leaflet.css';
import {
  DEFAULT_CENTER,
  formatTime,
  buildPopupHtml,
  buildCheckpointPopupHtml,
  getStaffInsideCheckpoint as getStaffInsideCheckpointData,
  escapeHtml,
} from '../../utils/mapUtils';

export default function OperationalMapCanvas({
  mapInstanceRef,
  markViewportControlled,
  navigatorVisible,
  locationSelectionMode,
  selectionDraft,
  setPendingLocation,
  setSelectionDraft,
  setLocationSelectionMode,
  setEditor,
  pendingLocation,
  selectedSearchLocation,
  visibleLayers,
  checkpoints,
  mappedStaff,
  selectedCheckpointId,
  setSelectedCheckpointId,
  incidents,
  onIncidentSelect,
  vehiclePositions,
  selectVehicle,
  vehicleTrail,
  routes,
  selectedRouteId,
  onRouteSelect,
  historyEnabled,
  routeGroups,
  selectedStaffId,
  focusStaff,
  applyInitialViewport,
  embedded,
  cancelLocationSelection,
}) {
  const mapRef = useRef(null);
  const [ready, setReady] = useState(false);

  const markerLayerRef = useRef(null);

  const routeLayerRef = useRef(null);

  const checkpointLayerRef = useRef(null);

  const incidentLayerRef = useRef(null);

  const vehicleLayerRef = useRef(null);

  const [selectionCursor, setSelectionCursor] = useState(null);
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
    const sizeTimer = window.setTimeout(() => map.invalidateSize({ pan: false }), 0);
    setReady(true);

    return () => {
      window.clearTimeout(sizeTimer);
      map.remove();
      unwatchUserInteraction();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      routeLayerRef.current = null;
      checkpointLayerRef.current = null;
      incidentLayerRef.current = null;
      vehicleLayerRef.current = null;
    };
  }, [mapInstanceRef, markViewportControlled]);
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
  }, [mapInstanceRef, navigatorVisible]);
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
  }, [
    mapInstanceRef,
    locationSelectionMode,
    selectionDraft,
    setEditor,
    setLocationSelectionMode,
    setPendingLocation,
    setSelectionDraft,
  ]);
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    const routeLayer = routeLayerRef.current;
    const checkpointLayer = checkpointLayerRef.current;
    const incidentLayer = incidentLayerRef.current;
    const vehicleLayer = vehicleLayerRef.current;
    if (!ready || !map || !markerLayer || !routeLayer || !checkpointLayer || !incidentLayer || !vehicleLayer)
      return;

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
      })
        .addTo(checkpointLayer)
        .bindTooltip('Ubicación seleccionada', { direction: 'top', offset: [0, -12] });
    }

    if (visibleLayers.checkpoints)
      checkpoints.forEach((c) => {
        const activityCount = getStaffInsideCheckpointData(mappedStaff, c).length;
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
        })
          .addTo(checkpointLayer)
          .bindPopup(buildCheckpointPopupHtml(c), { closeButton: false });

        L.marker([c.lat, c.lng], {
          icon: L.divIcon({
            className: `checkpoint-marker ${active ? 'is-active' : 'is-idle'} ${
              selected ? 'is-selected' : ''
            }`,
            html: `<div class="checkpoint-marker__halo" style="--checkpoint-color:${color}"><span class="checkpoint-marker__dot"></span></div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          }),
        })
          .addTo(checkpointLayer)
          .on('click', () => setSelectedCheckpointId(c.id))
          .bindTooltip(c.name, { direction: 'top', offset: [0, -16] });
      });

    if (visibleLayers.incidents)
      incidents
        .filter((incident) => incident.status === 'OPEN' || incident.status === 'IN_PROGRESS')
        .filter((incident) => incident.latitude != null && incident.longitude != null)
        .forEach((incident) => {
          const severityColor =
            incident.severity === 'CRITICAL'
              ? '#E55353'
              : incident.severity === 'HIGH'
              ? '#D99016'
              : '#6B8CFF';
          const marker = L.marker([Number(incident.latitude), Number(incident.longitude)], {
            icon: L.divIcon({
              className: 'incident-marker',
              html: `<div style="width:32px;height:32px;border-radius:10px 10px 10px 3px;transform:rotate(-45deg);background:${severityColor};border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center"><span style="color:white;font-weight:900;font-size:14px;transform:rotate(45deg)">!</span></div>`,
              iconSize: [32, 32],
              iconAnchor: [16, 30],
            }),
          });
          marker.bindPopup(
            `<div style="min-width:190px"><strong>${escapeHtml(
              incident.title
            )}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(
              incident.type || 'OTHER'
            )} · ${escapeHtml(
              incident.severity || 'MEDIUM'
            )}</div><div style="font-size:12px;margin-top:4px">${escapeHtml(
              incident.status || 'OPEN'
            )}</div></div>`,
            { closeButton: false }
          );
          marker.on('click', () => onIncidentSelect?.(incident));
          incidentLayer.addLayer(marker);
        });

    if (visibleLayers.vehicles)
      vehiclePositions
        .filter(
          (vehicle) =>
            vehicle.status !== 'INACTIVE' &&
            vehicle.tracking?.position &&
            ['LIVE', 'STALE', 'OFFLINE'].includes(vehicle.tracking.state)
        )
        .forEach((vehicle) => {
          const current = vehicle.tracking.position;
          const stale = vehicle.tracking.state !== 'LIVE';
          const marker = L.marker([current.lat, current.lng], {
            icon: L.divIcon({
              className: `vehicle-marker ${stale ? 'is-stale' : ''}`,
              html: `<div style="width:32px;height:32px;border-radius:9px;background:${
                stale ? '#6B7280' : '#2563EB'
              };border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:white;font-size:16px">▣</div>`,
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            }),
          });
          marker.bindPopup(
            `<div style="min-width:190px"><strong>${escapeHtml(
              vehicle.name || 'Vehículo'
            )}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(vehicle.type || 'OTHER')}${
              vehicle.identifier ? ` · ${escapeHtml(vehicle.identifier)}` : ''
            }</div><div style="font-size:12px;margin-top:4px">${
              stale ? 'STALE · última posición conocida' : 'LIVE'
            }</div><div style="font-size:12px;margin-top:4px">Última señal: ${formatTime(
              vehicle.tracking.lastSeen
            )}</div></div>`,
            { closeButton: false }
          );
          marker.on('click', () => selectVehicle(vehicle));
          vehicleLayer.addLayer(marker);
        });

    if (visibleLayers.routes && vehicleTrail.length > 1) {
      const trailPath = vehicleTrail.map((point) => [point.lat, point.lng]);
      L.polyline(trailPath, {
        color: '#111827',
        weight: 7,
        opacity: 0.42,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeLayer);
      L.polyline(trailPath, {
        color: '#F97316',
        weight: 4,
        opacity: 0.95,
        dashArray: '2 7',
        lineCap: 'round',
        lineJoin: 'round',
      })
        .addTo(routeLayer)
        .bindTooltip('Recorrido real del vehículo', { sticky: true });
    }

    if (visibleLayers.routes)
      routes
        .filter((route) => route.geometry?.type === 'LineString' && route.geometry.coordinates?.length > 1)
        .forEach((route) => {
          const selected = route.id === selectedRouteId;
          const palette = ['#6B8CFF', '#00B8A9', '#D99016', '#A56BFF', '#E55353'];
          const color =
            palette[
              Math.abs(
                String(route.id)
                  .split('')
                  .reduce((sum, char) => sum + char.charCodeAt(0), 0)
              ) % palette.length
            ];
          const path = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          const line = L.polyline(path, {
            color,
            weight: selected ? 7 : 4,
            opacity: selected ? 1 : 0.72,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(routeLayer);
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
          L.polyline(routePath, {
            color: routeColor,
            weight: 4,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(routeLayer);
        }
        if (routePath.length > 0) {
          L.circleMarker(routePath[0], {
            radius: 5,
            color: '#07110D',
            fillColor: '#6B8CFF',
            fillOpacity: 1,
            weight: 2,
          })
            .addTo(routeLayer)
            .bindTooltip('Inicio', { direction: 'top' });
          L.circleMarker(routePath[routePath.length - 1], {
            radius: 7,
            color: '#07110D',
            fillColor: routeColor,
            fillOpacity: 1,
            weight: 2,
          })
            .addTo(routeLayer)
            .bindTooltip('Última ubicación', { direction: 'top' });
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

    if (visibleLayers.staff)
      points.forEach((location) => {
        if (location.accuracy && location.accuracy <= 500) {
          L.circle([location.latitude, location.longitude], {
            radius: location.accuracy,
            color: location.is_online ? '#00E887' : '#929A9D',
            weight: 1,
            fillColor: location.is_online ? '#00E887' : '#929A9D',
            fillOpacity: 0.15,
          }).addTo(markerLayer);
        }

        const roleColor =
          location.role === 'coordinator' ? '#E55353' : location.role === 'lead' ? '#D99016' : '#00E887';
        const bgColor = location.is_online ? roleColor : '#303538';
        const opacityClass = location.is_online ? '' : 'opacity: 0.8; filter: grayscale(1);';
        const initials = (location.full_name || '??').substring(0, 2).toUpperCase();

        const selected = selectedStaffId === location.staff_id;
        const icon = L.divIcon({
          className: `staff-marker ${selected ? 'is-selected' : ''}`,
          html: `<div class="staff-marker__dot" style="background-color: ${bgColor}; ${opacityClass}">${initials}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([location.latitude, location.longitude], { icon });
        marker.bindPopup(buildPopupHtml(location), {
          closeButton: false,
          maxWidth: 260,
          className: 'rounded-xl overflow-hidden shadow-xl border-0 font-sans',
        });
        marker.on('click', () => focusStaff(location));
        markerLayer.addLayer(marker);
      });

    if (!selectedSearchLocation && points.length > 0) {
      applyInitialViewport(() => {
        const bounds = L.latLngBounds(points.map((location) => [location.latitude, location.longitude]));
        if (checkpoints.length > 0) checkpoints.forEach((c) => bounds.extend([c.lat, c.lng]));
        if (points.length === 1 && checkpoints.length === 0)
          map.setView([points[0].latitude, points[0].longitude], 15);
        else map.fitBounds(bounds.pad(0.18), { animate: true });
      });
    }
  }, [
    ready,
    mapInstanceRef,
    setSelectedCheckpointId,
    historyEnabled,
    routeGroups,
    mappedStaff,
    vehiclePositions,
    vehicleTrail,
    checkpoints,
    incidents,
    routes,
    selectedRouteId,
    pendingLocation,
    selectedSearchLocation,
    selectedCheckpointId,
    selectedStaffId,
    visibleLayers,
    onIncidentSelect,
    onRouteSelect,
    applyInitialViewport,
    focusStaff,
    selectVehicle,
  ]);
  return (
    <div
      className={`relative min-h-[420px] w-full flex-1 z-0 ${embedded ? '' : 'h-[clamp(500px,64vh,680px)]'}`}
    >
      {locationSelectionMode && (
        <div role="status" aria-live="polite" className="absolute bottom-5 left-1/2 z-[401] -translate-x-1/2">
          <Button type="button" variant="secondary" size="compact" onClick={cancelLocationSelection}>
            Cancelar checkpoint
          </Button>
          <span className="sr-only">Mové el cursor y hacé click para ubicar el checkpoint</span>
        </div>
      )}
      <div
        ref={mapRef}
        className="absolute inset-0 z-0"
        style={{ cursor: locationSelectionMode ? 'none' : 'grab' }}
      />
      {locationSelectionMode && selectionCursor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-[402] -translate-x-1/2 -translate-y-1/2"
          style={{ left: selectionCursor.x, top: selectionCursor.y }}
        >
          <span className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-brand-primary shadow-[0_0_0_7px_rgba(0,232,135,.22),0_0_0_14px_rgba(0,232,135,.10),0_10px_28px_rgba(0,0,0,.45)]">
            <span className="h-3.5 w-3.5 rounded-full bg-[#07110D]" />
            <span className="absolute -bottom-7 whitespace-nowrap rounded-lg border border-brand-primary/30 bg-[#07110D]/95 px-2.5 py-1 text-[10px] font-bold text-brand-primary shadow-lg">
              Crear checkpoint aquí
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
