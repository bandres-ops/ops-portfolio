import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Search, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { getDiscoverableEvents } from '../services/attendeeService';

const formatDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Fecha a confirmar';

export default function ExploreEvents() {
  const [search, setSearch] = useState('');
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, hasMore: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const result = await getDiscoverableEvents({ page: 1, search });
        if (active) { setEvents(result.events || []); setPagination(result.pagination || { page: 1, hasMore: false }); }
      } catch { if (active) setError('No pudimos cargar los eventos. Intentá nuevamente.'); }
      finally { if (active) setLoading(false); }
    }, search ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);
  const loadMore = async () => {
    const nextPage = Number(pagination.page || 1) + 1;
    setLoading(true);
    try {
      const result = await getDiscoverableEvents({ page: nextPage, search });
      setEvents((current) => [...current, ...(result.events || [])]); setPagination(result.pagination || pagination);
    } catch { setError('No pudimos cargar más eventos.'); }
    finally { setLoading(false); }
  };
  return <MobileShell>
    <header className="mb-5"><p className="text-sm font-semibold text-brand-primary">CATÁLOGO PÚBLICO</p><h1 className="mt-1 text-3xl font-bold">Explorar eventos</h1><p className="mt-2 text-sm text-text-secondary">Encontrá próximos encuentros publicados por distintas organizaciones.</p></header>
    <label className="relative mb-5 block"><span className="sr-only">Buscar eventos por nombre</span><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" /><input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} placeholder="Buscar por evento u organización" className="h-12 w-full rounded-xl border border-border bg-surface-base pl-10 pr-4 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20" /></label>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
    {!loading && !error && events.length === 0 && <EmptyState icon={Ticket} title="Todavía no hay eventos publicados" message="Cuando una organización publique eventos para descubrir, aparecerán acá." />}
    <div className="flex flex-col gap-4">{events.map((event) => <Card key={event.id} className="overflow-hidden p-0">
      {event.coverImage ? <img src={event.coverImage} alt={`Portada de ${event.name}`} className="h-44 w-full object-cover" loading="lazy" /> : <div className="grid h-28 place-items-center bg-brand-primary/10 text-brand-primary"><Ticket size={32} aria-hidden="true" /></div>}
      <div className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">{event.organization?.name}</p><h2 className="mt-1 text-xl font-bold">{event.name}</h2><p className="mt-2 line-clamp-3 text-sm text-text-secondary">{event.description || 'Conocé los detalles y sumate al evento.'}</p>
        <div className="mt-3 grid gap-2 text-sm text-text-secondary"><span className="flex items-center gap-2"><CalendarDays size={16} />{formatDate(event.startDate)}</span><span className="flex items-center gap-2"><MapPin size={16} />{event.location || 'Ubicación a confirmar'}</span><span className="flex items-center gap-2"><Ticket size={16} />{event.price > 0 ? `Pago · ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: event.currency || 'ARS' }).format(event.price)}` : 'Gratis'}{event.capacity > 0 ? ` · ${event.availableSpots} cupos` : ''}</span></div>
        <a href={event.publicUrl} target="_blank" rel="noreferrer" className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-brand-primary px-4 text-sm font-bold text-white">Ver evento e inscribirme</a>
      </div>
    </Card>)}</div>
    {loading && <p className="py-5 text-center text-sm text-text-secondary">Cargando eventos…</p>}
    {!loading && pagination.hasMore && <button type="button" onClick={loadMore} className="mt-5 min-h-11 w-full rounded-xl border border-border bg-surface-base font-semibold">Ver más eventos</button>}
    <p className="mt-7 text-center text-xs text-text-muted"><Link to="/login" className="underline">Mis eventos y entradas</Link> se mantienen en tu agenda personal.</p>
  </MobileShell>;
}
