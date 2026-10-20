import { useCallback, useEffect, useState } from 'react';
import { Eye, ImageUp, Palette, Save, Send, Trash2 } from 'lucide-react';
import { useLocation, useParams } from 'react-router-dom';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageHeader';
import PublicEventLinkPanel from '../components/events/PublicEventLinkPanel';
import PublicRouteEditor from '../components/events/PublicRouteEditor';
import { PublicEventInfoContent } from './PublicEventInfoPage';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { validateFile } from '../utils/fileValidation';

const empty = { publicDescription: '', publicLocation: '', coverImage: '', schedule: [], route: null, points: [], contacts: [], announcements: [] };
const inputClass = 'w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary';
const assetUrl = (value) => value?.startsWith('/') ? `${API_BASE_URL}${value}` : value;

export default function PublicEventPageAdmin() {
  const { eventId } = useParams();
  const location = useLocation();
  const [page, setPage] = useState({ draft: empty });
  const [eventSlug, setEventSlug] = useState('');
  const [eventStatus, setEventStatus] = useState('');
  const [eventInfo, setEventInfo] = useState(null);
  const [organizationBranding, setOrganizationBranding] = useState({});
  const [registrationPreviewSchema, setRegistrationPreviewSchema] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [discoverable, setDiscoverable] = useState(false);
  const [savingDiscovery, setSavingDiscovery] = useState(false);
  const [appearance, setAppearance] = useState({ logo_url: '', theme: {} });
  const [appearanceDirty, setAppearanceDirty] = useState({ logo: false, theme: [] });
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const load = useCallback(async () => {
    const [{ data }, event, organization] = await Promise.all([
      api.get(`/api/events/${eventId}/public-page`),
      api.get(`/api/events/${eventId}/settings`),
      api.get('/api/organization/branding').catch(() => ({ data: { data: { branding: {} } } })),
    ]);
    const model = data.data;
    const draft = { ...empty, ...model.draft };
    const eventModel = event.data?.data?.event || event.data?.data || {};
    setPage({ ...model, draft }); setEventInfo(eventModel);
    setOrganizationBranding(organization.data?.data?.branding || {});
    setEventSlug(eventModel.slug || '');
    setEventStatus(eventModel.status || '');
    setDiscoverable(eventModel.settings?.discoverable === true);
    setAppearance({
      logo_url: eventModel.settings?.logo_url || eventModel.settings?.branding?.logo_url || eventModel.settings?.branding?.logoUrl || '',
      theme: { ...(eventModel.settings?.branding?.theme || {}) },
    });
    setAppearanceDirty({ logo: false, theme: [] });
    try {
      const schemaResponse = await api.get(`/api/events/${eventId}/form-schema`);
      setRegistrationPreviewSchema(schemaResponse.data?.data?.registrationFormSchema || null);
    } catch {
      // Basic registration can still be previewed from its built-in fields if no custom schema is configured.
      setRegistrationPreviewSchema(null);
    }
  }, [eventId]);

  useEffect(() => { load().catch((err) => setError(err.response?.data?.error?.message || 'No pudimos cargar la página.')); }, [load]);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('section') === 'appearance' && page.draft) {
      document.getElementById('appearance')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.search, page.draft]);

  const currentContent = () => ({ ...page.draft });
  const previewLocation = () => {
    if (page.draft.publicLocation) return page.draft.publicLocation;
    if (typeof eventInfo?.location === 'string') return eventInfo.location;
    const location = eventInfo?.location || {};
    return [location.name, location.address, location.city, location.state, location.country].filter(Boolean).join(', ');
  };
  const previewFields = (registrationPreviewSchema?.sections || []).flatMap((section) => section.fields || []);
  const eventTheme = eventInfo?.settings?.branding?.theme || {};
  const organizationTheme = organizationBranding.theme || {};
  const effectiveTheme = {
    primary: appearance.theme.primary || eventTheme.primary || organizationTheme.primary || organizationBranding.brand_color || '#22B982',
    secondary: appearance.theme.secondary || eventTheme.secondary || organizationTheme.secondary || '#1B9A6D',
    accent: appearance.theme.accent || eventTheme.accent || organizationTheme.accent || '#F0A51B',
    background: appearance.theme.background || eventTheme.background || organizationTheme.background || '#0F1112',
    surface: appearance.theme.surface || eventTheme.surface || organizationTheme.surface || '#171B1D',
    text: appearance.theme.text || eventTheme.text || organizationTheme.text || '#F4F6F5',
  };
  const effectiveLogo = appearance.logo_url || eventInfo?.settings?.logo_url || eventInfo?.settings?.branding?.logo_url || eventInfo?.settings?.branding?.logoUrl || organizationBranding.logo_url || organizationBranding.logoUrl || '';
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
  const calculateRoute = async (route) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const { data } = await api.post(`/api/events/${eventId}/public-page/route/calculate`, { route });
      setPage((prev) => ({ ...prev, draft: { ...prev.draft, route: data.data.route } }));
      setMessage('Recorrido calculado y actualizado en el borrador. Guardá el borrador para conservar los demás cambios.');
      return data.data.route;
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || 'No pudimos calcular el recorrido.');
      return null;
    } finally { setBusy(false); }
  };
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
  const updateAppearanceColor = (key, value) => {
    setAppearance((current) => ({ ...current, theme: { ...current.theme, [key]: value.toUpperCase() } }));
    setAppearanceDirty((current) => ({ ...current, theme: current.theme.includes(key) ? current.theme : [...current.theme, key] }));
  };
  const saveAppearance = async () => {
    if (!appearanceDirty.logo && !appearanceDirty.theme.length) return;
    setSavingAppearance(true); setError(''); setMessage('');
    try {
      const settings = {};
      if (appearanceDirty.logo) settings.logo_url = appearance.logo_url.trim();
      if (appearanceDirty.theme.length) {
        const previous = eventInfo?.settings?.branding || {};
        const colorUpdates = Object.fromEntries(appearanceDirty.theme.map((key) => [key, appearance.theme[key]]));
        if (Object.values(colorUpdates).some((value) => !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value || ''))) {
          setError('Ingresá un color hexadecimal válido para guardar la apariencia.');
          return;
        }
        settings.branding = { ...previous, theme: { ...(previous.theme || {}), ...colorUpdates } };
      }
      const { data } = await api.patch(`/api/events/${eventId}/settings`, { settings });
      const updated = data?.data?.settings || {};
      setEventInfo((current) => ({ ...current, settings: { ...current?.settings, ...updated } }));
      setAppearanceDirty({ logo: false, theme: [] });
      setMessage('Apariencia guardada. La página pública usará estos mismos valores.');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos guardar la apariencia.');
    } finally { setSavingAppearance(false); }
  };
  const uploadLogo = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const result = validateFile(file, { maxSizeMB: 2, allowedMimeTypes: ['image/*'] });
    if (!result.isValid) { setError(result.error); return; }
    setUploadingLogo(true); setError('');
    try {
      const body = new FormData(); body.append('file', file);
      const response = await api.post(`/api/events/${eventId}/settings/upload-logo`, body);
      setAppearance((current) => ({ ...current, logo_url: response.data.data.url }));
      setAppearanceDirty((current) => ({ ...current, logo: true }));
      setMessage('Logo cargado. Guardá la apariencia para aplicar el cambio.');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos subir el logo.');
    } finally { setUploadingLogo(false); }
  };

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
    <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text-secondary">Prepará la información, la apariencia y el registro del evento. La publicación se controla al final de esta página.</p>

    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Información</h2>
      <label className="block space-y-2">Descripción pública<textarea className={`${inputClass} min-h-28`} maxLength={10000} value={page.draft.publicDescription || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, publicDescription: e.target.value } }))} /></label>
      <label className="block space-y-2">Ubicación pública<input className={inputClass} value={page.draft.publicLocation || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, publicLocation: e.target.value } }))} /></label>
      <label className="block space-y-2">Imagen de portada (URL HTTPS)<input className={inputClass} value={page.draft.coverImage || ''} onChange={(e) => setPage((p) => ({ ...p, draft: { ...p.draft, coverImage: e.target.value } }))} /></label>
    </section>
    <section id="appearance" className="space-y-4 rounded-2xl border border-border bg-surface p-5"><div><h2 className="flex items-center gap-2 text-lg font-bold"><Palette size={18} />Apariencia</h2><p className="mt-1 text-sm text-text-secondary">Estos valores se guardan en la configuración existente del evento. Las imágenes guardadas se conservan; no hace falta volver a cargarlas.</p></div>
      <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-3"><label className="block space-y-2 text-sm">Logo propio del evento (URL)<input className={inputClass} value={appearance.logo_url} onChange={(event) => { setAppearance((current) => ({ ...current, logo_url: event.target.value })); setAppearanceDirty((current) => ({ ...current, logo: true })); }} placeholder={organizationBranding.logo_url || organizationBranding.logoUrl ? 'Actualmente se usa el logo de la organización' : 'Pegá una URL HTTPS'} /></label><label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 text-sm font-semibold hover:border-brand-primary"><ImageUp size={17} />{uploadingLogo ? 'Subiendo…' : 'Subir logo'}<input type="file" accept="image/*" className="sr-only" onChange={uploadLogo} disabled={uploadingLogo} /></label>{effectiveLogo && <img src={assetUrl(effectiveLogo)} alt="Vista previa del logo que verá el público" className="h-16 max-w-full object-contain object-left" />}</div>
        <div className="grid gap-3 sm:grid-cols-3">{[['primary','Principal'],['secondary','Secundario'],['accent','Acento']].map(([key,label]) => <label key={key} className="space-y-2 text-xs font-semibold text-text-secondary"><span>{label}</span><input aria-label={`Color ${label}`} type="color" value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} className="h-11 w-full cursor-pointer rounded-lg border border-border bg-background p-1" /><input className={inputClass} aria-label={`Código color ${label}`} value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} /></label>)}</div></div>
      <div className="flex justify-end"><Button variant="secondary" onClick={saveAppearance} disabled={savingAppearance || uploadingLogo || (!appearanceDirty.logo && appearanceDirty.theme.length === 0)}>{savingAppearance ? 'Guardando…' : <><Save size={15} />Guardar apariencia</>}</Button></div>
    </section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Horarios</h2>{collectionEditor('Programación', 'schedule', [['label', 'Título', 'text'], ['time', 'Hora', 'text'], ['description', 'Descripción', 'textarea']], { label: '', time: '', description: '' }, 'Agregar horario')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><div><h2 className="text-lg font-bold">Ruta y mapa</h2><p className="mt-1 text-sm text-text-secondary">Buscá los lugares en el mapa; no hace falta escribir coordenadas ni JSON.</p></div>
      <PublicRouteEditor route={page.draft.route} onCalculate={calculateRoute} busy={busy} />
    </section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Puntos informativos</h2>{collectionEditor('Puntos', 'points', [['name', 'Nombre', 'text'], ['type', 'Tipo', 'select', [['departure','Salida'],['arrival','Llegada'],['rest','Descanso'],['hydration','Hidratación'],['medical','Asistencia médica'],['bathroom','Baño'],['food','Comida'],['meeting','Encuentro'],['information','Información'],['other','Otro']]], ['lat','Latitud','number'], ['lng','Longitud','number'], ['schedule','Horario opcional','text'], ['publicDescription','Descripción pública','textarea'], ['visible','Visible al público','checkbox']], { name: '', type: 'information', lat: '', lng: '', schedule: '', publicDescription: '', visible: true }, 'Agregar punto')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Contactos oficiales</h2>{collectionEditor('Contactos', 'contacts', [['label','Nombre o etiqueta','text'], ['type','Tipo','select', [['coordination','Coordinación'],['medical','Médico'],['emergency','Emergencias'],['information','Información'],['other','Otro']]], ['phone','Teléfono oficial','tel'], ['description','Descripción opcional','textarea'], ['visible','Visible al público','checkbox']], { label: '', type: 'information', phone: '', description: '', visible: true }, 'Agregar contacto')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><h2 className="text-lg font-bold">Avisos</h2>{collectionEditor('Avisos', 'announcements', [['title','Título','text'], ['message','Mensaje','textarea'], ['status','Estado','select', [['DRAFT','Borrador'],['PUBLISHED','Publicado al publicar la página'],['ARCHIVED','Archivado']]], ['expiresAt','Vence en (opcional)','datetime-local']], { title: '', message: '', status: 'DRAFT', expiresAt: '' }, 'Agregar aviso')}</section>
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5"><div><h2 className="text-lg font-bold">Publicación</h2><p className="mt-1 text-sm text-text-secondary">Revisá cómo se verá el borrador y decidí si querés publicar la página o incluir el evento en Explorar.</p></div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-4"><span className={`rounded-full px-3 py-1 text-xs font-bold ${page.isPublished ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'}`}>{page.isPublished ? 'VERSIÓN PUBLICADA' : 'NO PUBLICADA'}</span>{page.isPublished && page.draftRevision !== page.publishedRevision && <span className="text-sm font-semibold text-amber-300">CAMBIOS SIN PUBLICAR</span>}{page.publishedAt && <span className="text-sm text-text-secondary">Publicada: {new Date(page.publishedAt).toLocaleString()}</span>}<Button variant="secondary" onClick={() => setPreviewOpen((open) => !open)}><Eye size={16} />{previewOpen ? 'Cerrar vista previa' : 'Vista previa'}</Button></div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-background p-4"><div><h3 className="font-semibold">Mostrar en Explorar eventos</h3><p className="mt-1 max-w-2xl text-sm text-text-secondary">Los eventos existentes permanecen ocultos hasta que actives esta opción.</p></div><label className="inline-flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={discoverable} disabled={savingDiscovery} onChange={(event) => saveDiscovery(event.target.checked)} className="h-5 w-5 accent-brand-primary" /> Evento descubrible</label></div>
    </section>
    {previewOpen && <section className="space-y-3 rounded-2xl border border-border bg-surface p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Vista previa del borrador</h2><p className="text-xs text-text-secondary">Solo vos la ves; no publica cambios ni permite inscribirse.</p></div><div className="inline-flex rounded-lg border border-border p-1 text-xs"><button type="button" aria-pressed={previewDevice === 'desktop'} onClick={() => setPreviewDevice('desktop')} className={`rounded-md px-3 py-1.5 ${previewDevice === 'desktop' ? 'bg-background text-text-primary' : 'text-text-secondary'}`}>Escritorio</button><button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')} className={`rounded-md px-3 py-1.5 ${previewDevice === 'mobile' ? 'bg-background text-text-primary' : 'text-text-secondary'}`}>Móvil</button></div></div><div className={`mx-auto overflow-hidden rounded-xl border border-border ${previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'}`}><PublicEventInfoContent embedded previewOnly page={{ event: {
      name: eventInfo?.name || '', organizationName: eventInfo?.organization?.name || eventInfo?.organization_name || '',
      description: page.draft.publicDescription || eventInfo?.description || '', startDate: eventInfo?.startDate || eventInfo?.start_date,
      endDate: eventInfo?.endDate || eventInfo?.end_date, location: previewLocation(),
      coverImage: page.draft.coverImage || eventInfo?.settings?.coverImage || eventInfo?.settings?.coverUrl || '', ticketTypes: eventInfo?.settings?.ticket_types || [],
    }, schedule: page.draft.schedule || [], route: page.draft.route, points: (page.draft.points || []).filter((point) => point.visible !== false),
    contacts: (page.draft.contacts || []).filter((contact) => contact.visible !== false),
    announcements: (page.draft.announcements || []).filter((notice) => notice.status === 'PUBLISHED'),
  }} branding={{ logo: assetUrl(effectiveLogo), theme: effectiveTheme }} /><section className="border-t border-border bg-background p-5 text-text-primary"><p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Inscripción integrada</p><h3 className="mt-1 text-lg font-bold">{eventInfo?.registration_mode === 'quick' ? 'Compra rápida' : eventInfo?.registration_mode === 'basic' ? 'Registro básico' : 'Formulario personalizado'}</h3><p className="mt-1 text-sm text-text-secondary">{eventInfo?.registration_mode === 'custom' ? 'La página publicada mostrará el formulario personalizado ya configurado para este evento.' : eventInfo?.registration_mode === 'quick' ? 'El participante elegirá una entrada y completará los datos mínimos para comprar.' : 'El participante completará el registro básico con los datos requeridos.'}</p>{eventInfo?.registration_mode === 'custom' && previewFields.length > 0 ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{previewFields.map((field) => <div key={field.key || field.id} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-secondary">{field.type === 'heading' || field.type === 'paragraph' ? <p className="text-sm font-semibold text-text-primary">{field.label}</p> : <><label className="block font-medium">{field.label}{field.required ? ' *' : ''}</label>{field.helpText && <p className="mt-1 text-[11px]">{field.helpText}</p>}{field.type === 'select' || field.type === 'radio' ? <select disabled aria-label={field.label} className="mt-2 h-9 w-full rounded-md border border-border bg-background px-2">{(field.options || []).map((option) => <option key={option.id || option.value} value={option.value}>{option.label || option.value}</option>)}</select> : field.type === 'textarea' ? <textarea disabled aria-label={field.label} placeholder={field.placeholder || ''} className="mt-2 h-16 w-full rounded-md border border-border bg-background p-2" /> : field.type === 'checkbox' ? <input disabled aria-label={field.label} type="checkbox" className="mt-2 accent-brand-primary" /> : <input disabled aria-label={field.label} type={['text','date','number','file','password'].includes(field.type) ? field.type : 'text'} placeholder={field.placeholder || ''} className="mt-2 h-9 w-full rounded-md border border-border bg-background px-2" />}</>}</div>)}</div> : <div className="mt-4 grid gap-3 sm:grid-cols-2">{['Nombre y apellido', 'Correo electrónico', ...(eventInfo?.registration_mode === 'basic' ? ['Teléfono'] : []), ...(eventInfo?.registration_mode === 'quick' ? ['Tipo de entrada'] : ['Documento'])].map((label) => <div key={label} className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-secondary">{label}</div>)}</div>}<button type="button" disabled className="mt-4 rounded-xl px-5 py-3 text-sm font-semibold text-white opacity-70" style={{ backgroundColor: effectiveTheme.primary }}>{eventInfo?.registration_mode === 'quick' ? 'Comprar entrada' : eventInfo?.registration_mode === 'basic' ? 'Inscribirme' : 'Enviar inscripción'} · vista previa</button><p className="mt-2 text-xs text-text-muted">La vista previa no envía formularios ni inicia pagos.</p></section></div></section>}
    <div className="sticky bottom-3 flex flex-wrap justify-end gap-3 rounded-xl border border-border bg-background/95 p-3 backdrop-blur">
      <Button variant="secondary" onClick={save} disabled={busy}><Save size={16} /> Guardar borrador</Button>
      <Button onClick={publish} disabled={busy}><Send size={16} /> Publicar cambios</Button>
      {page.isPublished && <Button variant="secondary" onClick={unpublish} disabled={busy}><Trash2 size={16} /> Despublicar</Button>}
    </div>
  </main></div>;
}
