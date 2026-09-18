import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../../services/cartoBasemaps';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin } from 'lucide-react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

const isValidLocation = (location) => location && Number.isFinite(Number(location.latitude)) && Number.isFinite(Number(location.longitude)) && Number(location.latitude) >= -90 && Number(location.latitude) <= 90 && Number(location.longitude) >= -180 && Number(location.longitude) <= 180;

export default function IncidentLocationPicker({ open, value, defaultCenter, busy = false, onClose, onConfirm }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [selection, setSelection] = useState(value || null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    setSelection(value || null);
    setLocationError('');
    const center = isValidLocation(value) ? [Number(value.latitude), Number(value.longitude)] : defaultCenter;
    const map = L.map(mapRef.current, { zoomControl: true, attributionControl: true }).setView(center, isValidLocation(value) ? 15 : 12);
    L.tileLayer(CARTO_VOYAGER_TILE_URL, { attribution: CARTO_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    const setMarker = (latitude, longitude) => {
      const next = { latitude, longitude };
      setSelection(next);
      if (markerRef.current) markerRef.current.setLatLng([latitude, longitude]);
      else markerRef.current = L.marker([latitude, longitude]).addTo(map);
    };
    if (isValidLocation(value)) setMarker(Number(value.latitude), Number(value.longitude));
    map.on('click', (event) => setMarker(event.latlng.lat, event.latlng.lng));
    mapInstanceRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 0);
    return () => { map.remove(); mapInstanceRef.current = null; markerRef.current = null; };
  }, [open]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation || locating) return;
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition((position) => {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      setSelection({ latitude, longitude });
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([latitude, longitude], 16);
        if (markerRef.current) markerRef.current.setLatLng([latitude, longitude]);
        else markerRef.current = L.marker([latitude, longitude]).addTo(mapInstanceRef.current);
      }
      setLocating(false);
    }, (error) => {
      setLocationError(error?.code === 1 ? 'No pudimos acceder a tu ubicación. Podés seleccionar el punto manualmente en el mapa.' : 'No pudimos obtener tu ubicación. Podés seleccionar el punto manualmente en el mapa.');
      setLocating(false);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  };

  return <Dialog isOpen={open} onClose={() => !busy && !locating && onClose()} title="Agregar ubicación" description="Elegí el punto del incidente en el mapa o usá tu ubicación actual." size="wide">
    <div ref={mapRef} className="h-[min(58vh,480px)] min-h-[280px] w-full overflow-hidden rounded-xl border border-border" aria-label="Mapa para seleccionar la ubicación del incidente" />
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 text-xs text-text-secondary">{selection ? <><MapPin size={15} className="text-brand-primary" /> Punto seleccionado</> : 'Tocá el mapa para seleccionar un punto.'}</p><Button type="button" variant="secondary" onClick={useCurrentLocation} disabled={busy || locating}><LocateFixed size={15} />{locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}</Button></div>
    {locationError && <p className="mt-3 text-sm text-danger" role="alert">{locationError}</p>}
    <div className="mt-6 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose} disabled={busy || locating}>Cancelar</Button><Button type="button" onClick={() => selection && onConfirm(selection)} disabled={busy || locating || !isValidLocation(selection)}>Confirmar ubicación</Button></div>
  </Dialog>;
}
