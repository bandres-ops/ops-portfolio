import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, Eye, ImageUp, MapPin, Palette, Save, Send, Ticket, Trash2, X } from 'lucide-react';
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
import { formatMoney } from '../utils/publicEventPresentation';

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
  const [appearanceOpen, setAppearanceOpen] = useState(false);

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
    if (new URLSearchParams(location.search).get('section') === 'appearance') {
      setAppearanceOpen(true);
      document.getElementById('appearance')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.search]);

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

  const inputLabel = 'block space-y-1.5 text-xs font-medium text-text-secondary';
  const eventName = eventInfo?.name || 'Nombre del evento';
  const eventDate = eventInfo?.startDate || eventInfo?.start_date;
  const eventEndDate = eventInfo?.endDate || eventInfo?.end_date;
  const eventTickets = eventInfo?.settings?.ticket_types || [];
  const eventPrices = eventTickets.map((ticket) => Number(ticket.price || 0));
  const hasStandalonePrice = eventInfo?.price != null || eventInfo?.ticket_price != null;
  const configuredPrices = eventPrices.length ? eventPrices : hasStandalonePrice ? [Number(eventInfo.price ?? eventInfo.ticket_price)] : [];
  const paidPrices = configuredPrices.filter((price) => price > 0);
  const eventCurrency = eventTickets[0]?.currency || eventInfo?.currency || 'ARS';
  const priceLabel = configuredPrices.length === 0 ? 'A confirmar' : paidPrices.length === 0 ? 'Gratuito' : paidPrices.length < configuredPrices.length ? `Gratis y desde ${formatMoney(Math.min(...paidPrices), eventCurrency)}` : `Desde ${formatMoney(Math.min(...paidPrices), eventCurrency)}`;
  const eventLocation = previewLocation() || 'Ubicación a confirmar';
  const coverImage = page.draft.coverImage || eventInfo?.settings?.coverImage || eventInfo?.settings?.coverUrl || '';

  const collectionEditor = (title, key, fields, blank, addLabel) => <div>
    <div className="flex flex-wrap items-center justify-between gap-3 py-2"><div><h3 className="font-semibold text-text-primary">{title}</h3>{page.draft[key].length === 0 && <p className="mt-1 text-sm text-text-muted">Todavía no hay elementos.</p>}</div><button type="button" onClick={() => addCollectionItem(key, blank)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10 disabled:opacity-50"><span aria-hidden="true">＋</span>{addLabel}</button></div>
    {page.draft[key].map((item, index) => <article key={item.id} className="border-t border-border-subtle py-4">
      <div className="mb-3 flex items-center justify-between gap-3"><p className="min-w-0 truncate text-sm font-semibold text-text-primary">{item.label || item.title || item.name || `${title} ${index + 1}`}</p><button type="button" onClick={() => removeCollectionItem(key, index)} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs text-text-muted hover:bg-semantic-error/10 hover:text-danger"><Trash2 size={14} />Quitar</button></div>
      <div className="grid gap-3 sm:grid-cols-2">{fields.map(([field, label, type, options]) => <label key={field} className={`${inputLabel} ${type === 'textarea' ? 'sm:col-span-2' : ''}`}>
        <span>{label}</span>{type === 'select' ? <select className={inputClass} value={item[field] || options[0][0]} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
          : type === 'textarea' ? <textarea className={`${inputClass} min-h-20`} value={item[field] || ''} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })} />
            : type === 'checkbox' ? <span className="flex min-h-10 items-center gap-2 text-sm text-text-primary"><input type="checkbox" checked={item[field] !== false} onChange={(event) => updateCollection(key, index, { [field]: event.target.checked })} className="h-4 w-4 accent-brand-primary" />Mostrar en la página</span>
              : <input className={inputClass} type={type || 'text'} step={type === 'number' ? 'any' : undefined} value={item[field] ?? ''} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })} />}
      </label>)}</div>
    </article>)}
  </div>;

  const previewPanel = <>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"><div><h2 className="font-bold text-text-primary">Vista previa</h2><p className="mt-0.5 text-xs text-text-secondary">Así se verá tu página para el público.</p></div><div className="inline-flex rounded-lg border border-border-subtle bg-background p-1 text-xs"><button type="button" aria-pressed={previewDevice === 'desktop'} onClick={() => setPreviewDevice('desktop')} className={`rounded-md px-2.5 py-1.5 ${previewDevice === 'desktop' ? 'bg-surface text-text-primary' : 'text-text-secondary'}`}>Escritorio</button><button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')} className={`rounded-md px-2.5 py-1.5 ${previewDevice === 'mobile' ? 'bg-surface text-text-primary' : 'text-text-secondary'}`}>Móvil</button></div></div>
    <div className={`mx-auto overflow-hidden ${previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'}`}>
      <PublicEventInfoContent embedded previewOnly page={{ event: {
        name: eventName, organizationName: eventInfo?.organization?.name || eventInfo?.organization_name || '',
        description: page.draft.publicDescription || eventInfo?.description || '', startDate: eventDate,
        endDate: eventEndDate, location: eventLocation,
        coverImage: assetUrl(coverImage), ticketTypes: eventTickets,
      }, schedule: page.draft.schedule || [], route: page.draft.route, points: (page.draft.points || []).filter((point) => point.visible !== false),
      contacts: (page.draft.contacts || []).filter((contact) => contact.visible !== false),
      announcements: (page.draft.announcements || []).filter((notice) => notice.status === 'PUBLISHED'),
      }} branding={{ logo: assetUrl(effectiveLogo), theme: effectiveTheme }} />
      <section className="border-t border-border bg-background p-4 text-text-primary"><p className="text-xs font-semibold text-brand-primary">Inscripción integrada</p><h3 className="mt-1 font-bold">{eventInfo?.registration_mode === 'quick' ? 'Compra rápida' : eventInfo?.registration_mode === 'basic' ? 'Registro básico' : 'Formulario personalizado'}</h3><p className="mt-1 text-xs leading-5 text-text-secondary">{eventInfo?.registration_mode === 'custom' ? 'La página publicada mostrará el formulario personalizado configurado.' : eventInfo?.registration_mode === 'quick' ? 'El participante elegirá una entrada y completará los datos mínimos.' : 'El participante completará el registro básico.'}</p>
        {eventInfo?.registration_mode === 'custom' && previewFields.length > 0 ? <div className="mt-3 divide-y divide-border-subtle">{previewFields.map((field) => <div key={field.key || field.id} className="py-2 text-xs text-text-secondary">{field.type === 'heading' || field.type === 'paragraph' ? <p className="font-semibold text-text-primary">{field.label}</p> : <><label className="font-medium">{field.label}{field.required ? ' *' : ''}</label>{field.helpText && <p className="mt-1 text-[11px]">{field.helpText}</p>}{field.type === 'select' || field.type === 'radio' ? <select disabled aria-label={field.label} className="mt-2 h-9 w-full rounded-md border border-border bg-surface px-2">{(field.options || []).map((option) => <option key={option.id || option.value} value={option.value}>{option.label || option.value}</option>)}</select> : field.type === 'textarea' ? <textarea disabled aria-label={field.label} placeholder={field.placeholder || ''} className="mt-2 h-16 w-full rounded-md border border-border bg-surface p-2" /> : field.type === 'checkbox' ? <input disabled aria-label={field.label} type="checkbox" className="mt-2 accent-brand-primary" /> : <input disabled aria-label={field.label} type={['text','date','number','file','password'].includes(field.type) ? field.type : 'text'} placeholder={field.placeholder || ''} className="mt-2 h-9 w-full rounded-md border border-border bg-surface px-2" />}</>}</div>)}</div> : <div className="mt-3 divide-y divide-border-subtle text-xs text-text-secondary">{['Nombre y apellido', 'Correo electrónico', ...(eventInfo?.registration_mode === 'basic' ? ['Teléfono'] : []), ...(eventInfo?.registration_mode === 'quick' ? ['Tipo de entrada'] : ['Documento'])].map((label) => <p key={label} className="py-2">{label}</p>)}</div>}
        <button type="button" disabled className="mt-4 w-full rounded-xl px-4 py-3 text-sm font-semibold text-white opacity-75" style={{ backgroundColor: effectiveTheme.primary }}>{eventInfo?.registration_mode === 'quick' ? 'Comprar entrada' : eventInfo?.registration_mode === 'basic' ? 'Inscribirme' : 'Enviar inscripción'} · vista previa</button><p className="mt-2 text-center text-[11px] text-text-muted">La vista previa no envía formularios ni inicia pagos.</p>
      </section>
    </div>
  </>;

  return <div className="flex min-h-screen bg-background"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 overflow-y-auto px-5 pb-28 pt-6 md:px-8">
    <PageHeader title="Página pública" subtitle={eventName} badge={page.isPublished ? 'PUBLICADA' : 'BORRADOR'} actions={<button type="button" onClick={() => { setAppearanceOpen(true); document.getElementById('appearance')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover"><Palette size={16} />Editar diseño</button>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,.75fr)]">
      <div className="min-w-0">
        <PublicEventLinkPanel slug={eventSlug} status={eventStatus} compact />

        <section className="border-b border-border-subtle py-6">
          <h2 className="text-lg font-bold text-text-primary">Presentación</h2>
          <p className="mt-1 text-sm text-text-secondary">La página usa el nombre del evento y permite personalizar su presentación pública.</p>
          <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(260px,.95fr)]">
            <div className="space-y-3">
              <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-surface">
                {coverImage ? <img src={assetUrl(coverImage)} alt="Portada actual del evento" className="absolute inset-0 h-full w-full object-cover" /> : <div className="px-5 text-center"><ImageUp size={24} className="mx-auto text-text-muted" /><p className="mt-2 text-sm text-text-secondary">Todavía no hay portada</p></div>}
                {coverImage && <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />}
              </div>
              <label className={inputLabel}>Imagen de portada · URL HTTPS<input className={inputClass} value={page.draft.coverImage || ''} onChange={(event) => setPage((current) => ({ ...current, draft: { ...current.draft, coverImage: event.target.value } }))} placeholder="https://…" /></label>
            </div>
            <div className="space-y-3">
              <div><p className="text-xs font-medium text-text-secondary">Título del evento</p><p className="mt-1 text-base font-semibold text-text-primary">{eventName}</p><p className="mt-1 text-xs text-text-muted">Se modifica desde los datos generales del evento.</p></div>
              <label className={inputLabel}>Descripción pública<textarea className={`${inputClass} min-h-28`} maxLength={10000} value={page.draft.publicDescription || ''} onChange={(event) => setPage((current) => ({ ...current, draft: { ...current.draft, publicDescription: event.target.value } }))} placeholder="Contales qué hace especial este evento…" /></label>
            </div>
          </div>
          <div className="mt-4 grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-3">
            <div className="flex min-w-0 items-start gap-2"><CalendarDays size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div><p className="text-xs text-text-muted">Fecha</p><p className="mt-1 text-sm text-text-primary">{eventDate ? `${new Date(eventDate).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}${eventEndDate ? ` – ${new Date(eventEndDate).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}` : 'A confirmar'}</p></div></div>
            <div className="flex min-w-0 items-start gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div className="min-w-0 flex-1"><p className="text-xs text-text-muted">Ubicación pública</p><input aria-label="Ubicación pública" className="mt-1 w-full border-b border-border-subtle bg-transparent pb-1 text-sm text-text-primary outline-none focus:border-brand-primary" value={page.draft.publicLocation || ''} onChange={(event) => setPage((current) => ({ ...current, draft: { ...current.draft, publicLocation: event.target.value } }))} placeholder={eventLocation} /></div></div>
            <div className="flex min-w-0 items-start gap-2"><Ticket size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div><p className="text-xs text-text-muted">Precio</p><p className="mt-1 text-sm font-semibold text-text-primary">{priceLabel}</p></div></div>
          </div>
        </section>

        <details id="appearance" open={appearanceOpen} onToggle={(event) => setAppearanceOpen(event.currentTarget.open)} className="border-b border-border-subtle py-5 scroll-mt-5">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3"><span><span className="flex items-center gap-2 font-semibold text-text-primary"><Palette size={17} className="text-brand-primary" />Diseño y marca</span><span className="mt-1 block text-sm text-text-secondary">Logo y colores del evento. Se usan los valores de la organización si no los personalizás.</span></span><span className="text-sm font-medium text-brand-primary">{appearanceOpen ? 'Ocultar' : 'Editar diseño'}</span></summary>
          <div className="mt-4 grid gap-5 lg:grid-cols-2"><div className="space-y-3"><label className={inputLabel}>Logo propio del evento (URL)<input className={inputClass} value={appearance.logo_url} onChange={(event) => { setAppearance((current) => ({ ...current, logo_url: event.target.value })); setAppearanceDirty((current) => ({ ...current, logo: true })); }} placeholder={organizationBranding.logo_url || organizationBranding.logoUrl ? 'Se usa el logo de la organización' : 'Pegá una URL HTTPS'} /></label><label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10"><ImageUp size={16} />{uploadingLogo ? 'Subiendo…' : 'Subir logo'}<input type="file" accept="image/*" className="sr-only" onChange={uploadLogo} disabled={uploadingLogo} /></label>{effectiveLogo && <img src={assetUrl(effectiveLogo)} alt="Vista previa del logo" className="h-14 max-w-full object-contain object-left" />}</div>
            <div className="grid gap-3 sm:grid-cols-3">{[['primary','Principal'],['secondary','Secundario'],['accent','Acento']].map(([key,label]) => <label key={key} className={inputLabel}><span>{label}</span><input aria-label={`Color ${label}`} type="color" value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-border bg-background p-1" /><input className={inputClass} aria-label={`Código color ${label}`} value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} /></label>)}</div>
          </div><div className="mt-4 flex justify-end"><Button variant="secondary" onClick={saveAppearance} disabled={savingAppearance || uploadingLogo || (!appearanceDirty.logo && appearanceDirty.theme.length === 0)}>{savingAppearance ? 'Guardando…' : <><Save size={15} />Guardar diseño</>}</Button></div>
        </details>

        <section className="border-b border-border-subtle py-5"><div className="mb-2 flex items-start gap-2"><Clock3 size={17} className="mt-0.5 text-brand-primary" /><div><h2 className="font-semibold text-text-primary">Horarios importantes</h2><p className="mt-1 text-sm text-text-secondary">Programación que verá el público.</p></div></div>{collectionEditor('Programación', 'schedule', [['label', 'Título', 'text'], ['time', 'Hora', 'text'], ['description', 'Descripción', 'textarea']], { label: '', time: '', description: '' }, 'Agregar horario')}</section>

        <section className="border-b border-border-subtle py-5"><h2 className="font-semibold text-text-primary">Recorrido y puntos de encuentro</h2><p className="mt-1 text-sm text-text-secondary">Marcá el recorrido en el mapa y agregá los lugares útiles para los participantes.</p><div className="mt-4"><PublicRouteEditor route={page.draft.route} onCalculate={calculateRoute} busy={busy} /></div><div className="mt-5 border-t border-border-subtle pt-3">{collectionEditor('Puntos informativos', 'points', [['name', 'Nombre', 'text'], ['type', 'Tipo', 'select', [['departure','Salida'],['arrival','Llegada'],['rest','Descanso'],['hydration','Hidratación'],['medical','Asistencia médica'],['bathroom','Baño'],['food','Comida'],['meeting','Encuentro'],['information','Información'],['other','Otro']]], ['lat','Latitud','number'], ['lng','Longitud','number'], ['schedule','Horario opcional','text'], ['publicDescription','Descripción pública','textarea'], ['visible','Visible al público','checkbox']], { name: '', type: 'information', lat: '', lng: '', schedule: '', publicDescription: '', visible: true }, 'Agregar punto')}</div></section>

        <section className="border-b border-border-subtle py-5"><h2 className="font-semibold text-text-primary">Contactos y avisos</h2><p className="mt-1 text-sm text-text-secondary">Canales oficiales y mensajes importantes del evento.</p><div className="mt-3">{collectionEditor('Contactos oficiales', 'contacts', [['label','Nombre o etiqueta','text'], ['type','Tipo','select', [['coordination','Coordinación'],['medical','Médico'],['emergency','Emergencias'],['information','Información'],['other','Otro']]], ['phone','Teléfono oficial','tel'], ['description','Descripción opcional','textarea'], ['visible','Visible al público','checkbox']], { label: '', type: 'information', phone: '', description: '', visible: true }, 'Agregar contacto')}</div><div className="mt-4 border-t border-border-subtle pt-3">{collectionEditor('Avisos', 'announcements', [['title','Título','text'], ['message','Mensaje','textarea'], ['status','Estado','select', [['DRAFT','Borrador'],['PUBLISHED','Publicado al publicar la página'],['ARCHIVED','Archivado']]], ['expiresAt','Vence en (opcional)','datetime-local']], { title: '', message: '', status: 'DRAFT', expiresAt: '' }, 'Agregar aviso')}</div></section>

        <section className="py-5"><h2 className="font-semibold text-text-primary">Publicación</h2><p className="mt-1 text-sm text-text-secondary">Revisá el borrador y elegí cuándo publicarlo.</p><div className="mt-4 flex flex-wrap items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${page.isPublished ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'}`}>{page.isPublished ? 'PUBLICADA' : 'NO PUBLICADA'}</span>{page.isPublished && page.draftRevision !== page.publishedRevision && <span className="text-sm font-semibold text-amber-300">Cambios sin publicar</span>}{page.publishedAt && <span className="text-xs text-text-muted">Publicada: {new Date(page.publishedAt).toLocaleString()}</span>}</div><label className="mt-4 flex items-center justify-between gap-4 border-t border-border-subtle py-4"><span><span className="block font-semibold text-text-primary">Mostrar en Explorar eventos</span><span className="mt-1 block text-sm text-text-secondary">Los eventos existentes quedan ocultos hasta que actives esta opción.</span></span><input type="checkbox" checked={discoverable} disabled={savingDiscovery} onChange={(event) => saveDiscovery(event.target.checked)} className="h-5 w-5 shrink-0 accent-brand-primary" /></label></section>
      </div>

      <aside className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] min-w-0 overflow-y-auto rounded-2xl border border-border bg-surface xl:block">{previewPanel}</aside>
    </div>

    <div className="sticky bottom-0 z-20 -mx-5 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 px-5 py-3 backdrop-blur md:-mx-8 md:px-8"><div className="hidden min-w-0 text-xs text-text-muted sm:block">{busy ? 'Guardando cambios…' : message || 'Los cambios se guardan en el borrador hasta que publiques.'}</div><div className="ml-auto flex flex-wrap items-center gap-2"><Button variant="secondary" className="xl:hidden" onClick={() => setPreviewOpen(true)}><Eye size={16} />Vista previa</Button><Button variant="secondary" onClick={save} disabled={busy}><Save size={16} /> Guardar borrador</Button><Button onClick={publish} disabled={busy}><Send size={16} /> Publicar página</Button>{page.isPublished && <Button variant="secondary" onClick={unpublish} disabled={busy}><Trash2 size={16} /> Despublicar</Button>}</div></div>
    {previewOpen && <div className="fixed inset-0 z-50 bg-black/75 p-3 xl:hidden" role="dialog" aria-modal="true" aria-label="Vista previa del borrador"><div className="mx-auto flex h-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-surface"><div className="flex items-center justify-between border-b border-border-subtle px-4 py-2"><p className="font-semibold text-text-primary">Vista previa del borrador</p><button type="button" onClick={() => setPreviewOpen(false)} className="rounded-lg p-2 text-text-secondary hover:bg-surface-hover" aria-label="Cerrar vista previa"><X size={18} /></button></div><div className="min-h-0 flex-1 overflow-y-auto">{previewPanel}</div></div></div>}
  </main></div>;
}
