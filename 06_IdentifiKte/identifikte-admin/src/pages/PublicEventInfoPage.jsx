import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Clock3, MapPin, Phone, Mail, Megaphone, Route as RouteIcon, Ticket } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import { CARTO_ATTRIBUTION, CARTO_VOYAGER_TILE_URL } from '../services/cartoBasemaps';
import { formatMoney } from '../utils/publicEventPresentation';

const dateLabel = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }) : '';
const pointTypeLabel = (type) => ({ departure: 'Salida', arrival: 'Llegada', route_stop: 'Parada de recorrido', rest: 'Descanso', hydration: 'Hidratación', medical: 'Asistencia médica', bathroom: 'Baño', food: 'Comida', meeting: 'Encuentro', information: 'Información', other: 'Otro' }[type] || type || 'Punto informativo');
const pointDisplayName = (point, route) => {
  const currentName = String(point?.name || '').trim();
  if (!/^(salida|llegada)$/i.test(currentName)) return currentName;
  const waypoints = Array.isArray(route?.waypoints) ? route.waypoints : [];
  const namedEndpoint = waypoints.find((waypoint) => waypoint.id === point.id)
    || (point.type === 'departure' ? waypoints[0] : waypoints[waypoints.length - 1]);
  const routeName = String(namedEndpoint?.name || '').trim();
  return routeName && !/^(salida|llegada)$/i.test(routeName) ? routeName : currentName;
};

function EventMap({ route, points, primary }) {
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
      L.polyline(latLngs, { color: primary, weight: 5, opacity: 0.85 }).addTo(map.current);
      bounds.push(...latLngs);
    }
    const markers = (points || []).filter((point) => Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng)));
    const fallbackMarkers = markers.length ? markers : (route?.waypoints || []);
    fallbackMarkers.forEach((point) => {
      const latLng = [Number(point.lat), Number(point.lng)];
      const color = point.type === 'departure' ? '#4ade80' : point.type === 'arrival' ? '#fb923c' : '#a78bfa';
      L.circleMarker(latLng, { radius: point.type === 'departure' || point.type === 'arrival' ? 9 : 7, color: primary, weight: 2, fillColor: color, fillOpacity: 1 })
        .addTo(map.current)
        .bindPopup(point.name || 'Punto del recorrido');
      bounds.push(latLng);
    });
    if (bounds.length) map.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
    else map.current.setView([-34.6, -58.4], 10);
  }, [route, points, primary]);
  return <div ref={host} className="h-[320px] w-full rounded-2xl border border-white/10" aria-label="Mapa del recorrido" />;
}

export function PublicEventInfoContent({ page, embedded = false, previewOnly = false, branding = {} }) {
  if (!page) return null;
  const event = page.event || {};
  const points = page.points || [];
  const ticketTypes = Array.isArray(event.ticketTypes) ? event.ticketTypes : [];
  const theme = branding.theme || {};
  // The editor passes the official event palette as flat values. Prefer those
  // so preview and public page match the administrator's configured colors.
  const primary = theme.primary || theme.interactive?.primary || '#22B982';
  const hero = theme.background || theme.surfaces?.background || '#0F1112';
  const surface = theme.surface || theme.surfaces?.surface || '#171B1D';
  const text = theme.text || '#F4F6F5';
  const muted = theme.muted || '#B7C1BE';
  const logoUrl = branding.logo || branding.logo_url || event.logoUrl || '';
  const hasBodyContent = (page.announcements || []).length > 0
    || (page.schedule || []).length > 0
    || Boolean(page.route?.geometry || (page.route?.waypoints || []).length || points.length)
    || (page.contacts || []).length > 0
    || (event.ticketTypes || []).length > 0;
  const publicStyle = { '--public-primary': primary, '--public-hero': hero, '--public-surface': surface, '--public-text': text, '--public-muted': muted };
  const content = <>
    <header className={`relative overflow-hidden px-5 text-white sm:px-8 ${event.coverImage ? 'pb-10 pt-8' : 'pb-5 pt-5 sm:pb-6 sm:pt-6'}`} style={{ backgroundColor: hero }}>
      {event.coverImage && <div className="absolute inset-0 bg-cover opacity-20" style={{ backgroundImage: `url(${JSON.stringify(event.coverImage).slice(1, -1)})`, backgroundPosition: `${event.coverPosition?.x ?? 50}% ${event.coverPosition?.y ?? 50}%` }} />}
      <div className="relative mx-auto max-w-3xl">{logoUrl && <div className="mb-5 grid h-[76px] w-[76px] place-items-center rounded-full border border-white/70 bg-white/10 p-1 shadow-[0_0_0_4px_rgba(255,255,255,.12)]"><img src={logoUrl} alt={`Logo de ${event.organizationName || 'la organización'}`} className="h-full w-full rounded-full border border-white/35 bg-[var(--public-surface)] object-cover" /></div>}<p className="text-sm font-semibold uppercase tracking-[.18em]" style={{ color: primary }}>{event.organizationName}</p><h1 className="mt-3 text-3xl font-bold sm:text-5xl">{event.name}</h1>{event.description && <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 text-emerald-50 sm:text-lg">{event.description}</p>}
        <div className="mt-6 flex flex-wrap gap-3 text-sm text-emerald-50">{event.startDate && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><CalendarDays size={16} />{dateLabel(event.startDate)}{event.showEndDate && event.endDate && ` · hasta ${dateLabel(event.endDate)}`}</span>}{event.location && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><MapPin size={16} />{event.location}</span>}{ticketTypes.length > 0 ? ticketTypes.map((ticket) => { const available = ticket.available ?? (ticket.quantity == null ? null : Math.max(0, Number(ticket.quantity) - Number(ticket.soldCount || 0))); return <span key={ticket.id || ticket.name} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><Ticket size={16} />{ticket.name} · {ticket.price === 0 ? 'Gratis' : formatMoney(ticket.price, ticket.currency || event.currency || 'ARS')}{available != null && <span className="text-white/75">· {available} disponibles</span>}</span>; }) : (event.price != null && <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2"><Ticket size={16} />{event.price === 0 ? 'Gratuito' : formatMoney(event.price, event.currency || 'ARS')}{event.availableSpots != null && <span className="text-white/75">· {event.availableSpots} lugares disponibles</span>}</span>)}{embedded && previewOnly && <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-2 text-sm font-semibold">Vista previa · inscripción desactivada</span>}</div>
      </div>
    </header>
    {hasBodyContent && <div className={`mx-auto max-w-3xl space-y-5 px-4 py-6 text-[var(--public-text)] sm:px-8 sm:py-8 ${embedded ? '' : ''}`}>
      {(page.announcements || []).length > 0 && <section className="space-y-3"><h2 className="flex items-center gap-2 text-xl font-bold text-[var(--public-text)]"><Megaphone size={20} />Avisos</h2>{page.announcements.map((notice) => <article key={notice.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h3 className="font-bold">{notice.title}</h3><p className="mt-1 whitespace-pre-line text-sm leading-6 text-stone-700">{notice.message}</p>{notice.publishedAt && <p className="mt-2 text-xs text-[var(--public-muted)]">Publicado {dateLabel(notice.publishedAt)}</p>}</article>)}</section>}
      {(page.schedule || []).length > 0 && <section className="rounded-2xl border border-white/10 bg-[var(--public-surface)] p-5 shadow-sm"><h2 className="text-xl font-bold text-[var(--public-text)]">Horarios importantes</h2><ul className="mt-4 space-y-4">{page.schedule.map((item, index) => <li key={`${item.label}-${index}`} className="flex gap-3"><Clock3 size={18} className="mt-0.5 shrink-0" style={{ color: primary }} /><div><p className="font-semibold">{item.label}{item.time && <span className="ml-2" style={{ color: primary }}>{item.time}</span>}</p>{item.description && <p className="mt-1 text-sm text-[var(--public-muted)]">{item.description}</p>}</div></li>)}</ul></section>}
      {(page.route?.geometry || (page.route?.waypoints || []).length > 0 || points.length > 0) && <section className="space-y-4 rounded-2xl bg-[var(--public-surface)] p-5 text-[var(--public-text)] shadow-sm"><div><h2 className="flex items-center gap-2 text-xl font-bold text-[var(--public-text)]"><RouteIcon size={20} />Recorrido</h2>{page.route?.origin && <p className="mt-2 text-sm text-[var(--public-muted)]">{page.route.origin}{page.route.destination ? ` → ${page.route.destination}` : ''}</p>}{page.route?.distanceMeters && <p className="mt-1 text-xs text-[var(--public-muted)]">{(page.route.distanceMeters / 1000).toFixed(1)} km estimados</p>}</div><EventMap route={page.route} points={points} primary={primary} />{points.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{points.map((point) => <li key={point.id} className="rounded-xl border border-white/10 bg-black/10 px-3 py-2"><div className="flex items-baseline justify-between gap-3"><p className="truncate text-sm font-semibold">{pointDisplayName(point, page.route)}</p>{point.schedule && <p className="shrink-0 text-xs text-[var(--public-muted)]">{point.schedule}</p>}</div><p className="mt-0.5 text-xs font-semibold !text-violet-300" style={{ color: point.type === 'departure' ? '#4ade80' : point.type === 'arrival' ? '#fb923c' : '#c4b5fd' }}>{pointTypeLabel(point.type)}</p></li>)}</ul>}</section>}
            
      {(page.contacts || []).length > 0 && <footer className="space-y-4 border-t border-white/15 pt-6 text-[var(--public-text)]"><div><h2 className="text-xl font-bold text-[var(--public-text)]">¿Necesitás ayuda? Estamos para acompañarte</h2><p className="mt-1 text-sm text-[var(--public-muted)]">Contactá al equipo organizador por el canal que te resulte más cómodo.</p></div><ul className="flex flex-wrap gap-x-8 gap-y-5">{page.contacts.map((contact) => { const isEmail = contact.phone.includes('@'); return <li key={contact.id} className="min-w-0"><p className="font-semibold text-white">{contact.label}</p>{contact.description && <p className="mt-1 text-sm text-[var(--public-muted)]">{contact.description}</p>}<a className="mt-1 inline-flex items-center gap-2 font-semibold text-white transition-colors hover:text-[var(--public-primary)]" href={isEmail ? `mailto:${contact.phone}` : `tel:${contact.phone}`}>{isEmail ? <Mail size={16} /> : <Phone size={16} />}{contact.phone}</a></li>; })}</ul></footer>}
    </div>}
    {!embedded && <footer className="px-5 pb-8 text-center text-xs text-[var(--public-muted)]">Información publicada {dateLabel(page.publication?.publishedAt)}</footer>}
  </>;
  return embedded ? <section aria-label="Información pública del evento" className="overflow-hidden rounded-2xl border border-white/10 bg-[var(--public-hero)] text-[var(--public-text)]" style={publicStyle}>{content}</section>
    : <main className="min-h-screen bg-[var(--public-hero)] text-[var(--public-text)]" style={publicStyle}>{content}</main>;
}

export default function PublicEventInfoPage() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => { let active = true; api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`).then(({ data }) => { if (active) setPage(data.data); }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, [slug]);
  if (error) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] p-6 text-center"><div><h1 className="text-2xl font-bold text-[var(--public-text)]">Evento no disponible</h1><p className="mt-2 text-[var(--public-muted)]">La página no existe o todavía no fue publicada.</p></div></main>;
  if (!page) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] text-[var(--public-muted)]">Cargando información…</main>;
  return <PublicEventInfoContent page={page} />;
}
