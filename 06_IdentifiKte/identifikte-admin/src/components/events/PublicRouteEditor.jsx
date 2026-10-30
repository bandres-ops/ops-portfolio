import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Route as RouteIcon } from 'lucide-react';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../../services/cartoBasemaps';
import { Button } from '../ui/Button';

const routeStopTypes = new Set(['route_stop']);
const selected = (point) => point?.lat != null && point?.lng != null
  && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng))
  && Boolean(point?.address) && Boolean(point?.name?.trim());

function RouteMap({ route, points }) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);

  useEffect(() => {
    if (!element.current || mapRef.current) return undefined;
    const map = L.map(element.current, { scrollWheelZoom: false, zoomControl: true });
    L.tileLayer(CARTO_VOYAGER_TILE_URL, { attribution: CARTO_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    mapRef.current = map;
    layersRef.current = L.layerGroup().addTo(map);
    map.setView([-34.6, -58.4], 5);
    return () => { map.remove(); mapRef.current = null; layersRef.current = null; };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !layersRef.current) return;
    layersRef.current.clearLayers();
    const bounds = [];
    const coordinates = route?.geometry?.coordinates;
    if (Array.isArray(coordinates) && coordinates.length > 1) {
      const line = coordinates.map(([lng, lat]) => [Number(lat), Number(lng)]);
      L.polyline(line, { color: '#20b981', weight: 5 }).addTo(layersRef.current);
      bounds.push(...line);
    }
    points.filter(selected).forEach((point, index) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      L.circleMarker(latLng, { radius: 7, color: '#073b2d', fillColor: '#20b981', fillOpacity: 1 })
        .addTo(layersRef.current)
        .bindPopup(`${point.name || `Punto ${index + 1}`}${point.address ? ` · ${point.address}` : ''}`);
      bounds.push(latLng);
    });
    if (bounds.length) mapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
  }, [route, points]);

  return <div ref={element} className="h-64 w-full overflow-hidden rounded-xl border border-border" role="img" aria-label="Mapa con el trazado y los puntos del evento" />;
}

export default function PublicRouteEditor({ route, points = [], onCalculate, busy = false }) {
  const [calculatedRoute, setCalculatedRoute] = useState(route || null);
  const routeKey = JSON.stringify(route || null);

  useEffect(() => {
    setCalculatedRoute(route || null);
  }, [routeKey]);

  const routePoints = useMemo(() => {
    const visible = points.filter((point) => point.visible !== false && selected(point));
    return {
      origin: visible.find((point) => point.type === 'departure') || null,
      destination: visible.find((point) => point.type === 'arrival') || null,
      stops: visible.filter((point) => routeStopTypes.has(point.type)),
    };
  }, [points]);

  const canCalculate = Boolean(routePoints.origin && routePoints.destination);
  const calculate = async () => {
    if (!canCalculate) return;
    const next = await onCalculate({
      origin: routePoints.origin.address,
      destination: routePoints.destination.address,
      originPoint: routePoints.origin,
      destinationPoint: routePoints.destination,
      waypoints: routePoints.stops,
    });
    if (next) setCalculatedRoute(next);
  };

  return <section className="mt-4 space-y-3 border-t border-border-subtle pt-4">
    <div>
      <h3 className="text-sm font-semibold text-text-primary">Mapa y cálculo del recorrido</h3>
      <p className="mt-1 text-xs text-text-secondary">En la lista de arriba elegí el tipo de cada punto. El recorrido usa una <strong>Salida</strong>, una <strong>Llegada</strong> y, si hace falta, las <strong>Paradas de recorrido</strong>. Los puntos de encuentro e informativos siguen en la misma lista y aparecen en el mapa.</p>
    </div>
    <RouteMap route={calculatedRoute} points={points.filter((point) => point.visible !== false)} />
    {calculatedRoute?.distanceMeters != null && <p className="text-sm text-text-secondary"><RouteIcon size={15} className="mr-1 inline text-brand-primary" />{(calculatedRoute.distanceMeters / 1000).toFixed(1)} km · {calculatedRoute.durationSeconds ? `${Math.round(calculatedRoute.durationSeconds / 60)} min estimados` : 'duración no disponible'}</p>}
    {!canCalculate && <p className="flex items-center gap-2 text-xs text-amber-300"><MapPin size={14} />Agregá y completá un punto de tipo Salida y otro de tipo Llegada para calcular el recorrido.</p>}
    <Button onClick={calculate} disabled={busy || !canCalculate}><RouteIcon size={16} />{busy ? 'Calculando…' : 'Calcular recorrido'}</Button>
  </section>;
}
