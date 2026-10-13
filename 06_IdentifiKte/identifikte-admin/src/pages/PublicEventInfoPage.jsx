import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Clock3, MapPin, Phone, Megaphone } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';

const dateLabel = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }) : '';

function EventMap({ route, points }) {
  const host = useRef(null);
  const map = useRef(null);
  useEffect(() => {
    if (!host.current || map.current) return undefined;
    const instance = L.map(host.current, { scrollWheelZoom: false });
    L.tileLayer(CARTO_VOYAGER_TILE_URL, { attribution: CARTO_ATTRIBUTION, maxZoom: 19 }).addTo(instance);
    map.current = instance;
    return () => { instance.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    if (!map.current) return;
    map.current.eachLayer((layer) => { if (layer instanceof L.Polyline || layer instanceof L.CircleMarker) map.current.removeLayer(layer); });
    const bounds = [];
    const coordinates = route?.geometry?.coordinates;
    if (Array.isArray(coordinates) && coordinates.length > 1) {
      const latLngs = coordinates.map(([lng, lat]) => [lat, lng]);
      L.polyline(latLngs, { color: '#087f5b', weight: 5 }).addTo(map.current);
      bounds.push(...latLngs);
    }
    (route?.waypoints || []).forEach((point) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      L.circleMarker(latLng, { radius: 6, color: '#073b2d', fillColor: '#ffffff', fillOpacity: 1 }).addTo(map.current).bindPopup(point.name || 'Punto del recorrido');
      bounds.push(latLng);
    });
    (points || []).forEach((point) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      L.circleMarker(latLng, { radius: 7, color: '#073b2d', fillColor: '#12d28b', fillOpacity: 1 }).addTo(map.current).bindPopup(point.name);
      bounds.push(latLng);
    });
    if (bounds.length) map.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
    else map.current.setView([-34.6, -58.4], 10);
  }, [route, points]);
  return <div ref={host} className="h-[320px] w-full rounded-2xl border border-stone-200" aria-label="Mapa del recorrido" />;
}

export default function PublicEventInfoPage() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => { let active = true; api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`).then(({ data }) => { if (active) setPage(data.data); }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, [slug]);
  if (error) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] p-6 text-center"><div><h1 className="text-2xl font-bold text-stone-900">Evento no disponible</h1><p className="mt-2 text-stone-600">La página no existe o todavía no fue publicada.</p></div></main>;
  if (!page) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] text-stone-600">Cargando información…</main>;
  const event = page.event;
  const points = page.points || [];
  return <main className="min-h-screen bg-[#f5f7f5] text-stone-900">
    <header className="relative overflow-hidden bg-[#073b2d] px-5 pb-10 pt-8 text-white sm:px-8">
      {event.coverImage && <div className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url(${JSON.stringify(event.coverImage).slice(1, -1)})` }} />}
      <div className="relative mx-auto max-w-3xl"><p className="text-sm font-semibold uppercase tracking-[.18em] text-emerald-300">{event.organizationName}</p><h1 className="mt-3 text-3xl font-bold sm:text-5xl">{event.name}</h1>{event.description && <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 text-emerald-50 sm:text-lg">{event.description}</p>}
        <div className="mt-6 flex flex-wrap gap-3 text-sm text-emerald-50">{event.startDate && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><CalendarDays size={16} />{dateLabel(event.startDate)}{event.endDate && ` · hasta ${dateLabel(event.endDate)}`}</span>}{event.location && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><MapPin size={16} />{event.location}</span>}</div>
      </div>
    </header>
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      {(page.announcements || []).length > 0 && <section className="space-y-3"><h2 className="flex items-center gap-2 text-xl font-bold"><Megaphone size={20} />Avisos</h2>{page.announcements.map((notice) => <article key={notice.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h3 className="font-bold">{notice.title}</h3><p className="mt-1 whitespace-pre-line text-sm leading-6 text-stone-700">{notice.message}</p>{notice.publishedAt && <p className="mt-2 text-xs text-stone-500">Publicado {dateLabel(notice.publishedAt)}</p>}</article>)}</section>}
      {(page.schedule || []).length > 0 && <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-xl font-bold">Horarios importantes</h2><ul className="mt-4 space-y-4">{page.schedule.map((item, index) => <li key={`${item.label}-${index}`} className="flex gap-3"><Clock3 size={18} className="mt-0.5 shrink-0 text-emerald-700" /><div><p className="font-semibold">{item.label}{item.time && <span className="ml-2 text-emerald-800">{item.time}</span>}</p>{item.description && <p className="mt-1 text-sm text-stone-600">{item.description}</p>}</div></li>)}</ul></section>}
      {(page.route?.geometry || points.length > 0) && <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm"><div><h2 className="text-xl font-bold">Recorrido</h2>{page.route?.origin && <p className="mt-2 text-sm text-stone-600">{page.route.origin} → {page.route.destination}</p>}{page.route?.distanceMeters && <p className="mt-1 text-xs text-stone-500">{(page.route.distanceMeters / 1000).toFixed(1)} km estimados</p>}</div><EventMap route={page.route} points={points} />{points.length > 0 && <ul className="grid gap-3 sm:grid-cols-2">{points.map((point) => <li key={point.id} className="rounded-xl bg-stone-50 p-3"><p className="font-semibold">{point.name}</p><p className="text-xs capitalize text-emerald-800">{point.type}</p>{point.schedule && <p className="mt-1 text-sm text-stone-600">{point.schedule}</p>}{point.publicDescription && <p className="mt-1 text-sm text-stone-600">{point.publicDescription}</p>}</li>)}</ul>}</section>}
      {(page.contacts || []).length > 0 && <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-xl font-bold">Contactos oficiales</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{page.contacts.map((contact) => <li key={contact.id} className="rounded-xl bg-stone-50 p-4"><p className="font-semibold">{contact.label}</p>{contact.description && <p className="mt-1 text-sm text-stone-600">{contact.description}</p>}<a className="mt-3 inline-flex items-center gap-2 font-semibold text-emerald-800" href={`tel:${contact.phone}`}><Phone size={16} />{contact.phone}</a></li>)}</ul></section>}
    </div>
    <footer className="px-5 pb-8 text-center text-xs text-stone-500">Información publicada {dateLabel(page.publication?.publishedAt)}</footer>
  </main>;
}
