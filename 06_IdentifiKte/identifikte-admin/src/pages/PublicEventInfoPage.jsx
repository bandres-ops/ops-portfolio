import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Clock3, MapPin, Phone, Megaphone, Route as RouteIcon, Ticket } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';
import { formatMoney } from '../utils/publicEventPresentation';

const dateLabel = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }) : '';
const pointTypeLabel = (type) => ({ departure: 'Salida', arrival: 'Llegada', route_stop: 'Parada de recorrido', rest: 'Descanso', hydration: 'Hidratación', medical: 'Asistencia médica', bathroom: 'Baño', food: 'Comida', meeting: 'Encuentro', information: 'Información', other: 'Otro' }[type] || type || 'Punto informativo');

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
      L.polyline(latLngs, { color: '#20b981', weight: 5 }).addTo(map.current);
      bounds.push(...latLngs);
    }
    (route?.waypoints || []).forEach((point) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      if (!latLng.every(Number.isFinite)) return;
      L.circleMarker(latLng, { radius: 6, color: '#073b2d', fillColor: '#ffffff', fillOpacity: 1 }).addTo(map.current).bindPopup(point.name || 'Punto del recorrido');
      bounds.push(latLng);
    });
    (points || []).forEach((point) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      if (!latLng.every(Number.isFinite)) return;
      const alreadyOnRoute = (route?.waypoints || []).some((waypoint) => Number(waypoint.lat) === latLng[0] && Number(waypoint.lng) === latLng[1]);
      if (alreadyOnRoute) return;
      L.circleMarker(latLng, { radius: 7, color: '#073b2d', fillColor: '#12d28b', fillOpacity: 1 }).addTo(map.current).bindPopup(point.name);
      bounds.push(latLng);
    });
    if (bounds.length) map.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
    else map.current.setView([-34.6, -58.4], 10);
  }, [route, points]);
  return <div ref={host} className="h-[320px] w-full rounded-2xl border border-stone-200" aria-label="Mapa del recorrido" />;
}

export function PublicEventInfoContent({ page, embedded = false, previewOnly = false, branding = {} }) {
  if (!page) return null;
  const event = page.event || {};
  const points = page.points || [];
  const theme = branding.theme || {};
  const primary = theme.interactive?.primary || theme.primary || '#22B982';
  const hero = theme.surfaces?.background || theme.background || '#073b2d';
  const logoUrl = branding.logo || branding.logo_url || event.logoUrl || '';
  const hasBodyContent = (page.announcements || []).length > 0
    || (page.schedule || []).length > 0
    || Boolean(page.route?.geometry || (page.route?.waypoints || []).length || points.length)
    || (page.contacts || []).length > 0
    || (event.ticketTypes || []).length > 0;
  const publicStyle = { '--public-primary': primary, '--public-hero': hero };
  const content = <>
    <header className={`relative overflow-hidden px-5 text-white sm:px-8 ${event.coverImage ? 'pb-10 pt-8' : 'pb-5 pt-5 sm:pb-6 sm:pt-6'}`} style={{ backgroundColor: hero }}>
      {event.coverImage && <div className="absolute inset-0 bg-cover opacity-20" style={{ backgroundImage: `url(${JSON.stringify(event.coverImage).slice(1, -1)})`, backgroundPosition: `${event.coverPosition?.x ?? 50}% ${event.coverPosition?.y ?? 50}%` }} />}
      <div className="relative mx-auto max-w-3xl">{logoUrl && <div className="mb-5 grid h-[76px] w-[76px] place-items-center rounded-full border border-white/70 bg-white/10 p-1 shadow-[0_0_0_4px_rgba(255,255,255,.12)]"><img src={logoUrl} alt={`Logo de ${event.organizationName || 'la organización'}`} className="h-full w-full rounded-full border border-white/35 bg-white object-cover" /></div>}<p className="text-sm font-semibold uppercase tracking-[.18em]" style={{ color: primary }}>{event.organizationName}</p><h1 className="mt-3 text-3xl font-bold sm:text-5xl">{event.name}</h1>{event.description && <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 text-emerald-50 sm:text-lg">{event.description}</p>}
        <div className="mt-6 flex flex-wrap gap-3 text-sm text-emerald-50">{event.startDate && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><CalendarDays size={16} />{dateLabel(event.startDate)}{event.showEndDate && event.endDate && ` · hasta ${dateLabel(event.endDate)}`}</span>}{event.location && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><MapPin size={16} />{event.location}</span>}{(!event.ticketTypes?.length && event.price != null) && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><Ticket size={16} />{event.price === 0 ? 'Gratuito' : formatMoney(event.price, event.currency || 'ARS')}{event.hasAddons && ' · No incluye adicionales'}</span>}</div>
      </div>
    </header>
    {hasBodyContent && <div className={`mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8 ${embedded ? '' : ''}`}>
      {(page.announcements || []).length > 0 && <section className="space-y-3"><h2 className="flex items-center gap-2 text-xl font-bold"><Megaphone size={20} />Avisos</h2>{page.announcements.map((notice) => <article key={notice.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h3 className="font-bold">{notice.title}</h3><p className="mt-1 whitespace-pre-line text-sm leading-6 text-stone-700">{notice.message}</p>{notice.publishedAt && <p className="mt-2 text-xs text-stone-500">Publicado {dateLabel(notice.publishedAt)}</p>}</article>)}</section>}
      {(page.schedule || []).length > 0 && <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-xl font-bold">Horarios importantes</h2><ul className="mt-4 space-y-4">{page.schedule.map((item, index) => <li key={`${item.label}-${index}`} className="flex gap-3"><Clock3 size={18} className="mt-0.5 shrink-0" style={{ color: primary }} /><div><p className="font-semibold">{item.label}{item.time && <span className="ml-2" style={{ color: primary }}>{item.time}</span>}</p>{item.description && <p className="mt-1 text-sm text-stone-600">{item.description}</p>}</div></li>)}</ul></section>}
      {(page.route?.geometry || (page.route?.waypoints || []).length > 0 || points.length > 0) && <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm"><div><h2 className="flex items-center gap-2 text-xl font-bold"><RouteIcon size={20} />Recorrido</h2>{page.route?.origin && <p className="mt-2 text-sm text-stone-600">{page.route.origin}{page.route.destination ? ` → ${page.route.destination}` : ''}</p>}{page.route?.distanceMeters && <p className="mt-1 text-xs text-stone-500">{(page.route.distanceMeters / 1000).toFixed(1)} km estimados</p>}</div><EventMap route={page.route} points={points} />{points.length > 0 && <ul className="grid gap-3 sm:grid-cols-2">{points.map((point) => <li key={point.id} className="rounded-xl bg-stone-50 p-3"><p className="font-semibold">{point.name}</p><p className="text-xs text-emerald-800">{pointTypeLabel(point.type)}</p>{point.address && <p className="mt-1 text-sm text-stone-600">{point.address}</p>}{point.schedule && <p className="mt-1 text-sm text-stone-600">{point.schedule}</p>}{point.publicDescription && <p className="mt-1 text-sm text-stone-600">{point.publicDescription}</p>}</li>)}</ul>}</section>}
      {(page.contacts || []).length > 0 && <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-xl font-bold">Contactos oficiales</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{page.contacts.map((contact) => <li key={contact.id} className="rounded-xl bg-stone-50 p-4"><p className="font-semibold">{contact.label}</p>{contact.description && <p className="mt-1 text-sm text-stone-600">{contact.description}</p>}<a className="mt-3 inline-flex items-center gap-2 font-semibold text-emerald-800" href={`tel:${contact.phone}`}><Phone size={16} />{contact.phone}</a></li>)}</ul></section>}
      {Array.isArray(event.ticketTypes) && event.ticketTypes.length > 0 && <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-bold"><Ticket size={20} style={{ color: primary }} />Entradas y precios</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{event.ticketTypes.map((ticket) => { const available = ticket.available ?? (ticket.quantity == null ? null : Math.max(0, Number(ticket.quantity || 0) - Number(ticket.soldCount || 0))); return <li key={ticket.id || ticket.name} className="rounded-xl bg-stone-50 p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{ticket.name}</p>{ticket.description && <p className="mt-1 text-sm text-stone-600">{ticket.description}</p>}</div><span className="font-bold" style={{ color: primary }}>{ticket.price === 0 ? 'Gratis' : formatMoney(ticket.price, ticket.currency || 'ARS')}</span></div>{available != null && <p className="mt-2 text-xs text-stone-600">{available === 0 ? 'Agotada' : `${available} disponibles`}</p>}</li>; })}</ul>{event.hasAddons && <p className="mt-3 text-sm text-stone-600">El precio de las entradas no incluye adicionales.</p>}{embedded && (previewOnly ? <span className="mt-4 inline-flex rounded-xl px-5 py-3 font-semibold text-white" style={{ backgroundColor: `${primary}99` }}>Vista previa · inscripción desactivada</span> : <a href="#registro" className="mt-4 inline-flex rounded-xl px-5 py-3 font-semibold text-white" style={{ backgroundColor: primary }}>Ver inscripción</a>)}</section>}
    </div>}
    {!embedded && <footer className="px-5 pb-8 text-center text-xs text-stone-500">Información publicada {dateLabel(page.publication?.publishedAt)}</footer>}
  </>;
  return embedded ? <section aria-label="Información pública del evento" className="overflow-hidden rounded-2xl border border-[var(--brand-border)] bg-white text-stone-900" style={publicStyle}>{content}</section>
    : <main className="min-h-screen bg-[#f5f7f5] text-stone-900" style={publicStyle}>{content}</main>;
}

export default function PublicEventInfoPage() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => { let active = true; api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`).then(({ data }) => { if (active) setPage(data.data); }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, [slug]);
  if (error) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] p-6 text-center"><div><h1 className="text-2xl font-bold text-stone-900">Evento no disponible</h1><p className="mt-2 text-stone-600">La página no existe o todavía no fue publicada.</p></div></main>;
  if (!page) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] text-stone-600">Cargando información…</main>;
  return <PublicEventInfoContent page={page} />;
}
