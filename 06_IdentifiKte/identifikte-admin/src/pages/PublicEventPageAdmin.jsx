import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Globe2, Save, Send, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageHeader';
import PublicEventLinkPanel from '../components/events/PublicEventLinkPanel';

const empty = { publicDescription: '', publicLocation: '', coverImage: '', schedule: [], route: null, points: [], contacts: [], announcements: [] };
const inputClass = 'w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary';

export default function PublicEventPageAdmin() {
  const { eventId } = useParams();
  const [page, setPage] = useState({ draft: empty });
  const [eventSlug, setEventSlug] = useState('');
  const [eventStatus, setEventStatus] = useState('');
  const [routeText, setRouteText] = useState('null');
  const [routeCalcText, setRouteCalcText] = useState('{"origin":"","destination":"","originPoint":{"name":"","lat":0,"lng":0},"destinationPoint":{"name":"","lat":0,"lng":0},"waypoints":[]}');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [discoverable, setDiscoverable] = useState(false);
  const [savingDiscovery, setSavingDiscovery] = useState(false);

  const load = useCallback(async () => {
    const [{ data }, event] = await Promise.all([
      api.get(`/api/events/${eventId}/public-page`),
      api.get(`/api/events/${eventId}/settings`),
    ]);
    const model = data.data;
    const draft = { ...empty, ...model.draft };
    setPage(model); setEventSlug(event.data?.data?.event?.slug || event.data?.data?.slug || '');
    setEventStatus(event.data?.data?.event?.status || event.data?.data?.status || '');
    setDiscoverable(event.data?.data?.event?.settings?.discoverable === true);
    setRouteText(JSON.stringify(draft.route, null, 2));
  }, [eventId]);

  useEffect(() => { load().catch((err) => setError(err.response?.data?.error?.message || 'No pudimos cargar la página.')); }, [load]);

  const parseJson = (text, label) => { try { return JSON.parse(text); } catch { throw new Error(`${label}: revisá el JSON.`); } };
  const currentContent = () => ({ ...page.draft, route: parseJson(routeText, 'Ruta') });
  const updateCollection = (key, index, changes) => setPage((current) => ({ ...current, draft: { ...current.draft,
    [key]: current.draft[key].map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item) } }));
  const addCollectionItem = (key, item) => setPage((current) => ({ ...current, draft: { ...current.draft,
    [key]: [...current.draft[key], { id: crypto.randomUUID(), displayOrder: current.draft[key].length + 1, ...item }] } }));
  const removeCollectionItem = (key, index) => setPage((current) => ({ ...current, draft: { ...current.draft,
    [key]: current.draft[key].filter((_, itemIndex) => itemIndex !== index) } }));
  const run = async (action, success) => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); await load(); setMessage(success); }
    catch (err) { setError(err.message || err.response?.data?.error?.message || 'No pudimos guardar los cambios.'); }
    finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const content = currentContent();
    await api.patch(`/api/events/${eventId}/public-page`, { content });
  }, 'Borrador guardado. La versión publicada sigue sin cambios.');
  const calculateRoute = () => run(async () => {
    await api.patch(`/api/events/${eventId}/public-page`, { content: currentContent() });
    const route = parseJson(routeCalcText, 'Ruta');
    const { data } = await api.post(`/api/events/${eventId}/public-page/route/calculate`, { route });
    setRouteText(JSON.stringify(data.data.route, null, 2));
    setPage((prev) => ({ ...prev, draft: { ...prev.draft, route: data.data.route } }));
  }, 'Ruta OSRM calculada y guardada en el borrador.');
  const publish = () => run(async () => {
    await api.patch(`/api/events/${eventId}/public-page`, { content: currentContent() });
    await api.post(`/api/events/${eventId}/public-page/publish`);
  }, 'Cambios publicados.');
  const unpublish = () => run(async () => {
    await api.patch(`/api/events/${eventId}/public-page`, { content: currentContent() });
    await api.post(`/api/events/${eventId}/public-page/unpublish`);
  }, 'Página retirada del acceso público. El borrador se conservó.');
  const saveDiscovery = async (value) => {
    setSavingDiscovery(true); setError('');
    try {
      await api.patch(`/api/events/${eventId}/settings`, { settings: { discoverable: value } });
      setDiscoverable(value);
      setMessage(value ? 'El evento aparecerá en Explorar eventos.' : 'El evento ya no aparece en Explorar eventos.');
    } catch (err) { setError(err.response?.data?.error?.message || 'No pudimos actualizar la publicación.'); }
    finally { setSavingDiscovery(false); }
  };

  const jsonEditor = (title, value, setter, help, placeholder = '[]', readOnly = false) => <label className="block space-y-2"><span className="font-semibold text-text-primary">{title}</span><span className="block text-xs text-text-secondary">{help}</span><textarea readOnly={readOnly} className={`${inputClass} min-h-36 font-mono text-xs ${readOnly ? 'opacity-70' : ''}`} value={value} onChange={(event) => setter(event.target.value)} placeholder={placeholder} /></label>;
  const collectionEditor = (title, key, fields, blank, addLabel) => <section className="space-y-3 rounded-xl border border-border-subtle p-4">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{title}</h3><Button variant="secondary" onClick={() => addCollectionItem(key, blank)} disabled={busy}><span aria-hidden="true">＋</span> {addLabel}</Button></div>
    {page.draft[key].length === 0 && <p className="text-sm text-text-secondary">Todavía no hay elementos.</p>}
    {page.draft[key].map((item, index) => <article key={item.id} className="space-y-3 rounded-xl bg-background p-4">
      <div className="flex justify-end"><button type="button" onClick={() => removeCollectionItem(key, index)} className="inline-flex items-center gap-1 text-xs text-red-300"><Trash2 size={14} /> Quitar del borrador</button></div>
      <div className="grid gap-3 sm:grid-cols-2">{fields.map(([field, label, type, options]) => <label key={field} className={`space-y-1 text-xs text-text-secondary ${type === 'textarea' ? 'sm:col-span-2' : ''}`}>
        <span>{label}</span>{type === 'select' ? <select className={inputClass} value={item[field] || options[0][0]} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
          : type === 'textarea' ? <textarea className={`${inputClass} min-h-20`} value={item[field] || ''} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })} />
            : type === 'checkbox' ? <input type="checkbox" checked={item[field] !== false} onChange={(event) => updateCollection(key, index, { [field]: event.target.checked })} />
              : <input className={inputClass} type={type || 'text'} step={type === 'number' ? 'any' : undefined} value={item[field] ?? ''} onChange={(event) => updateCollection(key, index, { [field]: type === 'number' ? event.target.value : event.target.value })} />}
      </label>)}</div>
    </article>)}
  </section>;
  return <div className="flex min-h-screen bg-background"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 space-y-6 overflow-y-auto p-5 md:p-8">
    <PageHeader title="Página pública del evento" subtitle="Editá el borrador y publicalo cuando esté listo." badge="INFORMACIÓN PÚBLICA" />
    <PublicEventLinkPanel slug={eventSlug} status={eventStatus} />
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
      <div><h2 className="font-semibold">Mostrar en Explorar eventos</h2><p className="mt-1 max-w-2xl text-sm text-text-secondary">Al activarlo, cualquier participante podrá encontrar este evento en el catálogo público. Los eventos existentes permanecen ocultos hasta que los publiques.</p></div>
      <label className="inline-flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={discoverable} disabled={savingDiscovery} onChange={(event) => saveDiscovery(event.target.checked)} className="h-5 w-5 accent-brand-primary" /> Evento descubrible</label>
    </section>
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4">
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${page.isPublished ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'}`}>{page.isPublished ? 'VERSIÓN PUBLICADA' : 'NO PUBLICADA'}</span>
      {page.isPublished && page.draftRevision !== page.publishedRevision && <span className="text-sm font-semibold text-amber-300">CAMBIOS SIN PUBLICAR</span>}
      {page.publishedAt && <span className="text-sm text-text-secondary">Publicada: {new Date(page.publishedAt).toLocaleString()}</span>}
      {eventSlug && <a className="ml-auto inline-flex items-center gap-2 text-sm text-brand-primary" href={`/event-page/${eventSlug}`} target="_blank" rel="noreferrer">Preview público <ExternalLink size={15} /></a>}
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Información</h2>
      <label className="block space-y-2">Descripción pública<textarea className={`${inputClass} min-h-28`} maxLength={10000} value={page.draft.publicDescription || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, publicDescription: e.target.value } }))} /></label>
      <label className="block space-y-2">Ubicación pública<input className={inputClass} value={page.draft.publicLocation || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, publicLocation: e.target.value } }))} /></label>
      <label className="block space-y-2">Imagen de portada (URL HTTPS)<input className={inputClass} value={page.draft.coverImage || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, coverImage: e.target.value } }))} /></label>
      {collectionEditor('Horarios', 'schedule', [['label', 'Título', 'text'], ['time', 'Hora', 'text'], ['description', 'Descripción', 'textarea']], { label: '', time: '', description: '' }, 'Agregar horario')}
    </section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Ruta y mapa</h2>
      <label className="block space-y-2"><span className="font-semibold">Datos para calcular ruta</span><span className="text-xs text-text-secondary">Ingresá origen, destino y waypoints ordenados con coordenadas {`{name,lat,lng}`}.</span><textarea className={`${inputClass} min-h-40 font-mono text-xs`} value={routeCalcText} onChange={(e) => setRouteCalcText(e.target.value)} /></label>
      <Button onClick={calculateRoute} disabled={busy}><Globe2 size={16} /> Calcular/recalcular con OSRM</Button>
      {jsonEditor('Geometría y datos de la ruta calculada (solo lectura)', routeText, () => {}, 'La geometría final se guarda en draft y solo aparece al publicar.', 'null', true)}
    </section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Puntos informativos</h2>{collectionEditor('Puntos', 'points', [['name', 'Nombre', 'text'], ['type', 'Tipo', 'select', [['departure','Salida'],['arrival','Llegada'],['rest','Descanso'],['hydration','Hidratación'],['medical','Asistencia médica'],['bathroom','Baño'],['food','Comida'],['meeting','Encuentro'],['information','Información'],['other','Otro']]], ['lat','Latitud','number'], ['lng','Longitud','number'], ['schedule','Horario opcional','text'], ['publicDescription','Descripción pública','textarea'], ['visible','Visible al público','checkbox']], { name: '', type: 'information', lat: '', lng: '', schedule: '', publicDescription: '', visible: true }, 'Agregar punto')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Contactos oficiales</h2>{collectionEditor('Contactos', 'contacts', [['label','Nombre o etiqueta','text'], ['type','Tipo','select', [['coordination','Coordinación'],['medical','Médico'],['emergency','Emergencias'],['information','Información'],['other','Otro']]], ['phone','Teléfono oficial','tel'], ['description','Descripción opcional','textarea'], ['visible','Visible al público','checkbox']], { label: '', type: 'information', phone: '', description: '', visible: true }, 'Agregar contacto')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Avisos</h2>{collectionEditor('Avisos', 'announcements', [['title','Título','text'], ['message','Mensaje','textarea'], ['status','Estado','select', [['DRAFT','Borrador'],['PUBLISHED','Publicado al publicar la página'],['ARCHIVED','Archivado']]], ['expiresAt','Vence en (opcional)','datetime-local']], { title: '', message: '', status: 'DRAFT', expiresAt: '' }, 'Agregar aviso')}</section>
    <div className="sticky bottom-3 flex flex-wrap justify-end gap-3 rounded-xl border border-border bg-background/95 p-3 backdrop-blur">
      <Button variant="secondary" onClick={save} disabled={busy}><Save size={16} /> Guardar borrador</Button>
      <Button onClick={publish} disabled={busy}><Send size={16} /> Publicar cambios</Button>
      {page.isPublished && <Button variant="secondary" onClick={unpublish} disabled={busy}><Trash2 size={16} /> Despublicar</Button>}
    </div>
  </main></div>;
}
