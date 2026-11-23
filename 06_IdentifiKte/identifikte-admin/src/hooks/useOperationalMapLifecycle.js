import { useEffect } from 'react';
import L from 'leaflet';
import { DEFAULT_CENTER } from '../utils/mapUtils';
import { CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';
import { CARTO_ATTRIBUTION } from '../services/cartoBasemaps';
import { watchUserMapInteraction } from './useMapViewport';
export function useOperationalMapLifecycle({
  mapRef,
  mapInstanceRef,
  markerLayerRef,
  routeLayerRef,
  checkpointLayerRef,
  incidentLayerRef,
  vehicleLayerRef,
  markViewportControlled,
  setReady,
  navigatorVisible,
}) {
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
  }, [
    mapInstanceRef,
    markViewportControlled,
    checkpointLayerRef,
    incidentLayerRef,
    mapRef,
    markerLayerRef,
    routeLayerRef,
    setReady,
    vehicleLayerRef,
  ]);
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
  return {};
}
