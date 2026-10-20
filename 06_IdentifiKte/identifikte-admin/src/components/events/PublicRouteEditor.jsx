import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Plus, Trash2, Route as RouteIcon } from 'lucide-react';
import { MapSearch } from '../ui/MapSearch';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../../services/cartoBasemaps';
import { Button } from '../ui/Button';

const emptyPoint = () => ({ name: '', lat: null, lng: null });
const routePoints = (route) => {
  const points = Array.isArray(route?.waypoints) ? route.waypoints : [];
  if (!points.length) return { origin: emptyPoint(), destination: emptyPoint(), stops: [] };
  return {
    origin: { ...points[0] },
    destination: { ...points[points.length - 1] },
    stops: points.slice(1, -1).map((point) => ({ ...point })),
  };
};

function RouteMap({ route, points }) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);

  useEffect(() => {
    if (!element.current || mapRef.current) return undefined;
    const map = L.map(element.current, { scrollWheelZoom: false });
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
    points.filter((point) => Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng))).forEach((point, index) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      L.circleMarker(latLng, { radius: 7, color: '#073b2d', fillColor: '#20b981', fillOpacity: 1 }).addTo(layersRef.current).bindPopup(`${index === 0 ? 'Salida' : index === points.length - 1 ? 'Llegada' : `Parada ${index}`}: ${point.name || 'Punto seleccionado'}`);
      bounds.push(latLng);
    });
    if (bounds.length) mapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
  }, [route, points]);

  return <div ref={element} className="h-64 w-full overflow-hidden rounded-xl border border-border" aria-label="Vista previa del mapa de recorrido" />;
}

export default function PublicRouteEditor({ route, onCalculate, busy = false }) {
  const [origin, setOrigin] = useState(() => routePoints(route).origin);
  const [destination, setDestination] = useState(() => routePoints(route).destination);
  const [stops, setStops] = useState(() => routePoints(route).stops);
  const [calculatedRoute, setCalculatedRoute] = useState(route || null);

  useEffect(() => {
    const next = routePoints(route);
    setOrigin(next.origin);
    setDestination(next.destination);
    setStops(next.stops);
    setCalculatedRoute(route || null);
  }, [route]);

  const points = [origin, ...stops, destination];
  const selectPoint = (setter) => (lat, lng, name) => {
    setter({ lat, lng, name });
    setCalculatedRoute(null);
  };
  const updateStop = (index, changes) => setStops((current) => current.map((point, i) => i === index ? { ...point, ...changes } : point));

  const calculate = async () => {
    if (points.length < 2 || points.some((point) => !point.name || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng)))) return;
    const next = await onCalculate({
      origin: origin.name,
      destination: destination.name,
      originPoint: origin,
      destinationPoint: destination,
      waypoints: stops,
    });
    if (next) setCalculatedRoute(next);
  };

  const moveStop = (index, direction) => setStops((current) => {
    const target = index + direction;
    if (target < 0 || target >= current.length) return current;
    const next = [...current];
    [next[index], next[target]] = [next[target], next[index]];
    setCalculatedRoute(null);
    return next;
  });

  const pointEditor = (label, value, setter) => <div className="space-y-2 rounded-xl border border-border-subtle bg-background p-3">
    <p className="flex items-center gap-2 text-sm font-semibold text-text-primary"><MapPin size={15} className="text-brand-primary" />{label}</p>
    <MapSearch onSelectLocation={selectPoint(setter)} />
    <p className="text-xs text-text-secondary">{value.name ? `${value.name} · ${Number(value.lat).toFixed(5)}, ${Number(value.lng).toFixed(5)}` : 'Buscá una dirección y elegí un resultado.'}</p>
  </div>;

  return <div className="space-y-4">
    <p className="text-sm text-text-secondary">Buscá y elegí cada ubicación. El recorrido guardado no cambia hasta que calcules la ruta y guardes el borrador.</p>
    <div className="grid gap-3 md:grid-cols-2">
      {pointEditor('Punto de salida', origin, setOrigin)}
      {pointEditor('Punto de llegada', destination, setDestination)}
    </div>
    <section className="space-y-3 rounded-xl border border-border-subtle p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Paradas intermedias</h3><p className="text-xs text-text-secondary">Se visitan en el orden indicado.</p></div><Button variant="secondary" onClick={() => { setStops((current) => [...current, emptyPoint()]); setCalculatedRoute(null); }}><Plus size={15} />Agregar parada</Button></div>
      {stops.map((stop, index) => <div key={`stop-${index}`} className="space-y-2 rounded-xl bg-background p-3">
        <div className="flex items-center justify-between"><p className="text-sm font-medium">Parada {index + 1}</p><div className="flex gap-3"><button type="button" aria-label={`Mover parada ${index + 1} arriba`} disabled={index === 0} onClick={() => moveStop(index, -1)} className="text-xs text-brand-primary disabled:opacity-40">Subir</button><button type="button" aria-label={`Mover parada ${index + 1} abajo`} disabled={index === stops.length - 1} onClick={() => moveStop(index, 1)} className="text-xs text-brand-primary disabled:opacity-40">Bajar</button><button type="button" aria-label={`Quitar parada ${index + 1}`} onClick={() => { setStops((current) => current.filter((_, i) => i !== index)); setCalculatedRoute(null); }} className="text-danger"><Trash2 size={15} /></button></div></div>
        <MapSearch onSelectLocation={(lat, lng, name) => updateStop(index, { lat, lng, name })} />
        <p className="text-xs text-text-secondary">{stop.name ? `${stop.name} · ${Number(stop.lat).toFixed(5)}, ${Number(stop.lng).toFixed(5)}` : 'Buscá y seleccioná el lugar de esta parada.'}</p>
      </div>)}
      {!stops.length && <p className="text-sm text-text-secondary">No agregaste paradas.</p>}
    </section>
    <RouteMap route={calculatedRoute} points={points} />
    {calculatedRoute?.distanceMeters != null && <p className="text-sm text-text-secondary"><RouteIcon size={15} className="mr-1 inline text-brand-primary" />{(calculatedRoute.distanceMeters / 1000).toFixed(1)} km · {calculatedRoute.durationSeconds ? `${Math.round(calculatedRoute.durationSeconds / 60)} min estimados` : 'duración no disponible'}</p>}
    <Button onClick={calculate} disabled={busy || points.some((point) => !point.name || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng)))}><RouteIcon size={16} />{busy ? 'Calculando…' : 'Calcular recorrido'}</Button>
  </div>;
}
