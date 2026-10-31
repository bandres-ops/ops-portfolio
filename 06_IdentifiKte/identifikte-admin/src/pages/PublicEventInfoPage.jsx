import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Clock3, Phone, Mail, Megaphone, Route as RouteIcon, Ticket } from 'lucide-react';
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
  const ticketAvailability = ticketTypes.map((ticket) => ticket.available ?? (ticket.quantity == null ? null : Math.max(0, Number(ticket.quantity) - Number(ticket.soldCount || 0))));
  const availableTicketCount = ticketAvailability.length && ticketAvailability.every((count) => count != null && Number.isFinite(Number(count)))
    ? ticketAvailability.reduce((total, count) => total + Number(count), 0)
    : event.availableSpots;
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
      {event.coverImage && <div className="absolute inset-0 bg-cover opacity-35" style={{ backgroundImage: `url(${JSON.stringify(event.coverImage).slice(1, -1)})`, backgroundPosition: `${event.coverPosition?.x ?? 50}% ${event.coverPosition?.y ?? 50}%` }} />} {event.coverImage && <div className="absolute inset-0 bg-gradient-to-r from-[#0b0f0f]/90 via-[#0b0f0f]/55 to-[#0b0f0f]/20" />}
      <div className="relative mx-auto max-w-5xl">{logoUrl && <div className="mb-5 grid h-[76px] w-[76px] place-items-center rounded-full border border-white/70 bg-white/10 p-1 shadow-[0_0_0_4px_rgba(255,255,255,.12)]"><img src={logoUrl} alt={`Logo de ${event.organizationName || 'la organización'}`} className="h-full w-full rounded-full border border-white/35 bg-[var(--public-surface)] object-cover" /></div>}<p className="text-sm font-semibold uppercase tracking-[.18em]" style={{ color: primary }}>{event.organizationName}</p><h1 className="mt-3 text-3xl font-bold sm:text-5xl">{event.name}</h1>{event.description && <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 text-emerald-50 sm:text-lg">{event.description}</p>}
        <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm text-emerald-50">
          {event.startDate && <span className="inline-flex items-center gap-2 text-white/90"><CalendarDays size={16} />{dateLabel(event.startDate)}{event.showEndDate && event.endDate && ` · hasta ${dateLabel(event.endDate)}`}</span>}
          {availableTicketCount != null && <span className="inline-flex items-center gap-2 text-white/90"><Ticket size={16} />{availableTicketCount} entradas disponibles</span>}
          {embedded && previewOnly && <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-2 text-sm font-semibold">Vista previa · inscripción desactivada</span>}
        </div>
      </div>
    </header>
    {hasBodyContent && <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 text-[var(--public-text)] sm:px-8 sm:py-10">
      {(page.announcements || []).length > 0 && <section className="space-y-3"><h2 className="flex items-center gap-2 text-xl font-bold text-[var(--public-text)]"><Megaphone size={20} />Avisos</h2>{page.announcements.map((notice) => <article key={notice.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h3 className="font-bold">{notice.title}</h3><p className="mt-1 whitespace-pre-line text-sm leading-6 text-stone-700">{notice.message}</p>{notice.publishedAt && <p className="mt-2 text-xs text-[var(--public-muted)]">Publicado {dateLabel(notice.publishedAt)}</p>}</article>)}</section>}
      {(page.schedule || []).length > 0 && <section className="space-y-4 border-t border-white/10 pt-6"><h2 className="text-xl font-bold text-[var(--public-text)]">Horarios importantes</h2><ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{page.schedule.map((item, index) => <li key={`${item.label}-${index}`} className="flex gap-3"><Clock3 size={18} className="mt-0.5 shrink-0" style={{ color: primary }} /><div><p className="font-semibold">{item.label}{item.time && <span className="ml-2" style={{ color: primary }}>{item.time}</span>}</p>{item.description && <p className="mt-1 text-sm text-[var(--public-muted)]">{item.description}</p>}</div></li>)}</ul></section>}
      {(page.route?.geometry || (page.route?.waypoints || []).length > 0 || points.length > 0) && <section className="space-y-5 border-t border-white/10 pt-6 text-[var(--public-text)]"><div><h2 className="flex items-center gap-2 text-xl font-bold text-[var(--public-text)]"><RouteIcon size={20} style={{ color: primary }} />Recorrido</h2>{page.route?.origin && <p className="mt-1 text-sm text-[var(--public-muted)]">{page.route.origin}{page.route.destination ? ` → ${page.route.destination}` : ''}</p>}{page.route?.distanceMeters && <p className="mt-1 text-xs text-[var(--public-muted)]">{(page.route.distanceMeters / 1000).toFixed(1)} km estimados</p>}</div><div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(220px,.75fr)]"><div className="hidden md:block"><EventMap route={page.route} points={points} primary={primary} /></div>{points.length > 0 && <ol className="relative ml-2 border-l border-white/15 pl-6">{points.map((point) => { const color = point.type === 'departure' ? '#4ade80' : point.type === 'arrival' ? '#fb923c' : '#c4b5fd'; return <li key={point.id} className="relative pb-5 last:pb-0"><span aria-hidden="true" className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-[var(--public-hero)]" style={{ backgroundColor: color }} /><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-[var(--public-text)]">{pointDisplayName(point, page.route)}</p><p className="mt-0.5 text-xs font-medium" style={{ color }}>{pointTypeLabel(point.type)}</p></div>{point.schedule && <p className="shrink-0 pt-0.5 text-xs text-[var(--public-muted)]">{point.schedule}</p>}</div></li>; })}</ol>}</div></section>}
            
      {(page.contacts || []).length > 0 && <footer className="space-y-4 border-t border-white/15 pt-6 text-[var(--public-text)]"><div><h2 className="text-xl font-bold text-[var(--public-text)]">¿Necesitás ayuda? Estamos para acompañarte</h2><p className="mt-1 text-sm text-[var(--public-muted)]">Contactá al equipo organizador por el canal que te resulte más cómodo.</p></div><ul className="flex flex-wrap gap-x-8 gap-y-5">{page.contacts.map((contact) => { const isEmail = contact.phone.includes('@'); return <li key={contact.id} className="min-w-0"><p className="font-semibold text-white">{contact.label}</p>{contact.description && <p className="mt-1 text-sm text-[var(--public-muted)]">{contact.description}</p>}<a className="mt-1 inline-flex items-center gap-2 font-semibold text-white transition-colors hover:text-[var(--public-primary)]" href={isEmail ? `mailto:${contact.phone}` : `tel:${contact.phone}`}>{isEmail ? <Mail size={16} /> : <Phone size={16} />}{contact.phone}</a></li>; })}</ul></footer>}
    </div>}
    {!embedded && <footer className="px-5 pb-8 text-center text-xs text-[var(--public-muted)]">Información publicada {dateLabel(page.publication?.publishedAt)}</footer>}
  </>;
  return embedded ? <section aria-label="Información pública del evento" className="w-full overflow-hidden text-[var(--public-text)]" style={publicStyle}>{content}</section>
    : <main className="min-h-screen bg-[var(--public-hero)] text-[var(--public-text)]" style={publicStyle}>{content}</main>;
}

export default function PublicEventInfoPage() {
  const { slug } = useParams();
  const [loadedPage, setLoadedPage] = useState(null);
  const [errorSlug, setErrorSlug] = useState(null);
  // A route can reuse this component when the slug changes. Never show the
  // previous event while the new event request is still in flight.
  const page = loadedPage?.slug === slug ? loadedPage.data : null;
  const error = errorSlug === slug;
  useEffect(() => {
    if (window.location.hostname === 'admin.identifikte.app') {
      window.location.replace(`https://identifikte.app${window.location.pathname}${window.location.search}${window.location.hash}`);
      return undefined;
    }
    let active = true;
    api.get(`/api/public/event-pages/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (active) setLoadedPage({ slug, data: data.data }); })
      .catch(() => { if (active) setErrorSlug(slug); });
    return () => { active = false; };
  }, [slug]);
  if (error) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] p-6 text-center"><div><h1 className="text-2xl font-bold text-[var(--public-text)]">Evento no disponible</h1><p className="mt-2 text-[var(--public-muted)]">La página no existe o todavía no fue publicada.</p></div></main>;
  if (!page) return <main className="grid min-h-screen place-items-center bg-[#f5f7f5] text-[var(--public-muted)]">Cargando información…</main>;
  return <PublicEventInfoContent page={page} />;
}
