import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Plus, Trash2, Route as RouteIcon } from 'lucide-react';
import { MapSearch } from '../ui/MapSearch';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../../services/cartoBasemaps';
import { Button } from '../ui/Button';

const emptyPoint = (name = '') => ({ id: crypto.randomUUID(), name, address: '', lat: null, lng: null });
const pointFrom = (point, name) => ({
  id: point?.id || crypto.randomUUID(),
  name,
  address: point?.address || point?.name || '',
  lat: point?.lat == null ? null : Number(point.lat),
  lng: point?.lng == null ? null : Number(point.lng),
});
const routePoints = (route) => {
  const points = Array.isArray(route?.waypoints) ? route.waypoints : [];
  if (!points.length) return { origin: emptyPoint('SALIDA'), destination: emptyPoint('LLEGADA'), stops: [] };
  if (points.length === 1) return { origin: pointFrom(points[0], 'SALIDA'), destination: emptyPoint('LLEGADA'), stops: [] };
  return {
    origin: pointFrom(points[0], 'SALIDA'),
    destination: pointFrom(points[points.length - 1], 'LLEGADA'),
    stops: points.slice(1, -1).map((point, index) => pointFrom(point, point.name || `Parada ${index + 1}`)),
  };
};
const selected = (point) => point?.lat != null && point?.lng != null && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng)) && Boolean(point?.address) && Boolean(point?.name?.trim());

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
      L.circleMarker(latLng, { radius: 7, color: '#073b2d', fillColor: '#20b981', fillOpacity: 1 }).addTo(layersRef.current).bindPopup(`${point.name || `Punto ${index + 1}`}${point.address ? ` · ${point.address}` : ''}`);
      bounds.push(latLng);
    });
    if (bounds.length) mapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
  }, [route, points]);

  return <div ref={element} className="h-64 w-full overflow-hidden rounded-xl border border-border" role="img" aria-label="Mapa con el trazado y los puntos del recorrido del evento" />;
}

export default function PublicRouteEditor({ route, onCalculate, onDraftChange, mapPoints = [], busy = false }) {
  const initial = useMemo(() => routePoints(route), [route]);
  const [origin, setOrigin] = useState(initial.origin);
  const [destination, setDestination] = useState(initial.destination);
  const [stops, setStops] = useState(initial.stops);
  const [calculatedRoute, setCalculatedRoute] = useState(route || null);
  const routeKey = JSON.stringify(route || null);

  useEffect(() => {
    const next = routePoints(route);
    setOrigin(next.origin);
    setDestination(next.destination);
    setStops(next.stops);
    setCalculatedRoute(route || null);
  // routeKey keeps parent renders from resetting the editor when only unrelated draft fields change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const points = [origin, ...stops, destination];
  const emitDraft = (nextOrigin, nextDestination, nextStops) => {
    const waypoints = [nextOrigin, ...nextStops, nextDestination].filter(selected).map((point) => ({ ...point }));
    onDraftChange?.({
      origin: nextOrigin.address,
      destination: nextDestination.address,
      waypoints,
      geometry: null,
      distanceMeters: null,
      durationSeconds: null,
      calculatedAt: null,
    }, { origin: nextOrigin, destination: nextDestination, stops: nextStops });
  };
  const changePoint = (kind, next) => {
    const nextOrigin = kind === 'origin' ? next : origin;
    const nextDestination = kind === 'destination' ? next : destination;
    setOrigin(nextOrigin);
    setDestination(nextDestination);
    setCalculatedRoute(null);
    emitDraft(nextOrigin, nextDestination, stops);
  };
  const selectPoint = (kind) => (lat, lng, address) => {
    const current = kind === 'origin' ? origin : destination;
    changePoint(kind, { ...current, name: kind === 'origin' ? 'SALIDA' : 'LLEGADA', address, lat, lng });
  };
  const invalidatePoint = (kind) => {
    const current = kind === 'origin' ? origin : destination;
    if (!current.address && current.lat == null) return;
    changePoint(kind, { ...current, address: '', lat: null, lng: null });
  };
  const updateStop = (index, changes) => {
    setStops((current) => {
      const next = current.map((point, i) => i === index ? { ...point, ...changes } : point);
      setCalculatedRoute(null);
      emitDraft(origin, destination, next);
      return next;
    });
  };
  const calculate = async () => {
    if (!selected(origin) || !selected(destination) || stops.some((point) => !selected(point))) return;
    const next = await onCalculate({
      origin: origin.address,
      destination: destination.address,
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
    emitDraft(origin, destination, next);
    return next;
  });
  const pointEditor = (label, value, kind) => <div className="space-y-2 border-b border-border-subtle pb-4">
    <p className="flex items-center gap-2 text-sm font-semibold text-text-primary"><MapPin size={15} className="text-brand-primary" />{label}</p>
    <MapSearch initialValue={value.address || ''} ariaLabel={label} onSelectLocation={selectPoint(kind)} onInvalidateSelection={() => invalidatePoint(kind)} />
    <p className="text-xs text-text-secondary">{selected(value) ? `${value.name} · ${value.address}` : 'Escribí una dirección o lugar y elegí una sugerencia.'}</p>
  </div>;

  return <div className="space-y-4">
    <p className="max-w-3xl text-sm text-text-secondary">Elegí la salida, la llegada y las paradas. El mapa muestra solo el recorrido y sus puntos; no incluye el monitoreo operativo en vivo.</p>
    <div className="grid gap-x-6 md:grid-cols-2">
      {pointEditor('Punto de salida · SALIDA', origin, 'origin')}
      {pointEditor('Punto de llegada · LLEGADA', destination, 'destination')}
    </div>
    <section className="space-y-3 border-b border-border-subtle pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Paradas intermedias</h3><p className="text-xs text-text-secondary">Cada parada tiene un nombre y una dirección; podés cambiar su orden.</p></div><Button variant="secondary" onClick={() => {
        const next = [...stops, emptyPoint(`Parada ${stops.length + 1}`)];
        setStops(next); setCalculatedRoute(null); emitDraft(origin, destination, next);
      }}><Plus size={15} />Agregar parada</Button></div>
      {stops.map((stop, index) => <div key={stop.id} className="space-y-3 border-l-2 border-brand-primary/40 pl-3">
        <div className="flex items-end justify-between gap-3">
          <label className="flex-1 space-y-1.5 text-xs font-medium text-text-secondary"><span className="block text-sm font-semibold text-text-primary">Parada {index + 1}</span><span>Nombre de la parada</span><input className="w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary" value={stop.name} onChange={(event) => updateStop(index, { name: event.target.value })} placeholder={`Parada ${index + 1}`} /></label>
          <div className="flex shrink-0 gap-2 pb-1"><button type="button" aria-label={`Mover parada ${index + 1} arriba`} disabled={index === 0} onClick={() => moveStop(index, -1)} className="text-xs text-brand-primary disabled:opacity-40">Subir</button><button type="button" aria-label={`Mover parada ${index + 1} abajo`} disabled={index === stops.length - 1} onClick={() => moveStop(index, 1)} className="text-xs text-brand-primary disabled:opacity-40">Bajar</button><button type="button" aria-label={`Quitar parada ${index + 1}`} onClick={() => { const next = stops.filter((_, i) => i !== index); setStops(next); setCalculatedRoute(null); emitDraft(origin, destination, next); }} className="text-danger"><Trash2 size={15} /></button></div>
        </div>
        <MapSearch initialValue={stop.address || ''} ariaLabel={`Dirección de ${stop.name || `parada ${index + 1}`}`} onSelectLocation={(lat, lng, address) => updateStop(index, { address, lat, lng })} onInvalidateSelection={() => { if (stop.address || stop.lat != null) updateStop(index, { address: '', lat: null, lng: null }); }} />
        <p className="text-xs text-text-secondary">{selected(stop) ? stop.address : 'Buscá y seleccioná la dirección de esta parada.'}</p>
      </div>)}
      {!stops.length && <p className="text-sm text-text-muted">No agregaste paradas intermedias.</p>}
    </section>
    <div><p className="mb-2 text-sm font-semibold text-text-primary">Vista previa del recorrido</p><RouteMap route={calculatedRoute} points={[...points, ...mapPoints]} /></div>
    {calculatedRoute?.distanceMeters != null && <p className="text-sm text-text-secondary"><RouteIcon size={15} className="mr-1 inline text-brand-primary" />{(calculatedRoute.distanceMeters / 1000).toFixed(1)} km · {calculatedRoute.durationSeconds ? `${Math.round(calculatedRoute.durationSeconds / 60)} min estimados` : 'duración no disponible'}</p>}
    <Button onClick={calculate} disabled={busy || !selected(origin) || !selected(destination) || stops.some((point) => !selected(point))}><RouteIcon size={16} />{busy ? 'Calculando…' : 'Calcular recorrido'}</Button>
  </div>;
}
