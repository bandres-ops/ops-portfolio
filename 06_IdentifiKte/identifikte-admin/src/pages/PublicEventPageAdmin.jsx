import { useCallback, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { CalendarDays, ChevronDown, Clock3, ImageUp, MapPin, Palette, Save, Send, Ticket, Trash2 } from 'lucide-react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import PublicEventLinkPanel from '../components/events/PublicEventLinkPanel';
import PublicRouteEditor from '../components/events/PublicRouteEditor';
import { MapSearch } from '../components/ui/MapSearch';
import { PublicEventInfoContent } from './PublicEventInfoPage';
import { API_BASE_URL } from '../services/apiBaseUrl';
import { validateFile } from '../utils/fileValidation';
import { formatMoney } from '../utils/publicEventPresentation';
import EventFormBuilderPage from './EventFormBuilderPage';
import RegistrationField from '../components/forms/RegistrationField';
import { evaluateFieldLogic } from '../utils/registrationFormSchema';

const empty = { publicDescription: '', publicLocation: '', coverImage: '', coverPosition: { x: 50, y: 50 }, showEndDate: false, schedule: [], route: null, points: [], contacts: [], announcements: [] };
const inputClass = 'w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary';
const assetUrl = (value) => value?.startsWith('/') ? `${API_BASE_URL}${value}` : value;

export default function PublicEventPageAdmin({ canManageInformation = true }) {
  const { eventId } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState({ draft: empty });
  const [eventSlug, setEventSlug] = useState('');
  const [eventStatus, setEventStatus] = useState('');
  const [eventInfo, setEventInfo] = useState(null);
  const [organizationBranding, setOrganizationBranding] = useState({});
  const [registrationPreviewSchema, setRegistrationPreviewSchema] = useState(null);
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [formDirty, setFormDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [discoverable, setDiscoverable] = useState(false);
  const [savingDiscovery, setSavingDiscovery] = useState(false);
  const [appearance, setAppearance] = useState({ logo_url: '', theme: {} });
  const [appearanceDirty, setAppearanceDirty] = useState({ logo: false, theme: [] });
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverDrag = useRef(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [editorSection, setEditorSection] = useState('presentation');
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [collapsedCollectionItems, setCollapsedCollectionItems] = useState({});
  const editorSections = [['presentation', 'Presentación', 'Portada y descripción'], ['schedule', 'Horarios', 'Agenda del evento'], ['route', 'Recorrido y puntos', 'Mapa, salida y encuentros'], ['contacts', 'Contactos y avisos', 'Canales oficiales'], ['publication', 'Publicar', 'Visibilidad del evento']];
  const requestedTab = searchParams.get('tab');
  const availableTabs = canManageInformation ? ['information', 'registration', 'preview'] : ['registration', 'preview'];
  const activeTab = availableTabs.includes(requestedTab) ? requestedTab : canManageInformation ? 'information' : 'registration';

  const load = useCallback(async () => {
    if (!canManageInformation) {
      const { data } = await api.get(`/api/events/${eventId}/form-schema`);
      const model = data?.data || {};
      setEventSlug(model.slug || '');
      setEventInfo({ name: model.name || '', registration_mode: model.registrationMode || 'custom', organization_name: model.organizationName || '', organization: { name: model.organizationName || '' } });
      setOrganizationBranding(model.organizationBranding || {});
      setRegistrationPreviewSchema(model.registrationFormSchema || null);
      return;
    }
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
  }, [canManageInformation, eventId]);

  useEffect(() => { load().catch((err) => setError(err.response?.data?.error?.message || 'No pudimos cargar la página.')); }, [load]);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('section') === 'appearance') {
      setAppearanceOpen(true);
      document.getElementById('appearance')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.search]);
  useEffect(() => {
    if (activeTab === 'information' && appearanceOpen) {
      document.getElementById('appearance')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeTab, appearanceOpen]);
  useEffect(() => {
    if (!editorModalOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setEditorModalOpen(false); };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [editorModalOpen]);

  const currentContent = () => ({ ...page.draft });
  const previewLocation = () => {
    if (page.draft.publicLocation) return page.draft.publicLocation;
    if (typeof eventInfo?.location === 'string') return eventInfo.location;
    const location = eventInfo?.location || {};
    return [location.name, location.address, location.city, location.state, location.country].filter(Boolean).join(', ');
  };
  const previewFields = (registrationPreviewSchema?.sections || []).flatMap((section) => section.fields || []);
  const registrationMode = eventInfo?.registrationMode || eventInfo?.registration_mode || 'basic';
  const selectTab = (tab) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.set('tab', tab);
    next.delete('section');
    return next;
  }, { replace: true });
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
    catch (err) { setError(err.response?.data?.error?.message || err.message || 'No pudimos guardar los cambios.'); }
    finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const content = currentContent();
    content.points = content.points.filter((point) => point.name?.trim() || point.address || point.lat != null || point.lng != null);
    if (content.points.some((point) => !point.name?.trim() || !point.address || point.lat == null || point.lng == null)) {
      throw new Error('Completá el nombre y elegí una dirección para cada punto, o quitá los que estén incompletos.');
    }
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
    const content = currentContent();
    content.points = content.points.filter((point) => point.name?.trim() || point.address || point.lat != null || point.lng != null);
    if (content.points.some((point) => !point.name?.trim() || !point.address || point.lat == null || point.lng == null)) {
      throw new Error('Completá el nombre y elegí una dirección para cada punto informativo, o quitá los que estén incompletos.');
    }
    await api.patch(`/api/events/${eventId}/public-page`, { content });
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

  const uploadCover = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const result = validateFile(file, { maxSizeMB: 5, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/avif'] });
    if (!result.isValid) { setError(result.error); return; }
    setUploadingCover(true); setError(''); setMessage('');
    try {
      const body = new FormData(); body.append('file', file);
      const response = await api.post(`/api/events/${eventId}/public-page/upload-cover`, body);
      setPage((current) => ({ ...current, draft: { ...current.draft, coverImage: response.data.data.url } }));
      setMessage('Portada cargada. Guardá el borrador para conservarla.');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos subir la portada.');
    } finally { setUploadingCover(false); }
  };

  const setCoverPosition = (axis, value) => setPage((current) => ({ ...current, draft: {
    ...current.draft,
    coverPosition: { x: 50, y: 50, ...(current.draft.coverPosition || {}), [axis]: Number(value) },
  } }));
  const beginCoverDrag = (event) => {
    if (!coverImage || event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    coverDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      width: bounds.width, height: bounds.height, position: { x: 50, y: 50, ...(page.draft.coverPosition || {}) } };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const moveCoverDrag = (event) => {
    const drag = coverDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPage((current) => ({ ...current, draft: { ...current.draft, coverPosition: {
      x: Math.max(0, Math.min(100, Math.round(drag.position.x - ((event.clientX - drag.x) / Math.max(drag.width, 1)) * 100))),
      y: Math.max(0, Math.min(100, Math.round(drag.position.y - ((event.clientY - drag.y) / Math.max(drag.height, 1)) * 100))),
    } } }));
  };

  const selectPublicLocation = (lat, lng, address) => {
    const point = { id: 'public-route-start', name: 'SALIDA', address, lat: Number(lat), lng: Number(lng) };
    setPage((current) => ({ ...current, draft: { ...current.draft, publicLocation: address,
      route: { ...(current.draft.route || {}), origin: address, waypoints: [{ ...point }, ...(current.draft.route?.waypoints || []).slice(1)], geometry: null, distanceMeters: null, durationSeconds: null, calculatedAt: null },
      points: [{ id: 'public-route-start', name: 'SALIDA', type: 'departure', address, lat: Number(lat), lng: Number(lng), visible: true, displayOrder: 0 }, ...(current.draft.points || []).filter((item) => item.id !== 'public-route-start')] } }));
  };
  const clearPublicLocation = () => setPage((current) => ({ ...current, draft: { ...current.draft, publicLocation: '',
    route: current.draft.route ? { ...current.draft.route, origin: '', waypoints: (current.draft.route.waypoints || []).slice(1), geometry: null, distanceMeters: null, durationSeconds: null, calculatedAt: null } : null,
    points: (current.draft.points || []).filter((point) => point.id !== 'public-route-start') } }));

  const inputLabel = 'block space-y-1.5 text-xs font-medium text-text-secondary';
  const activeEditorSection = editorSections.find(([section]) => section === editorSection);
  const eventName = eventInfo?.name || 'Nombre del evento';
  const eventDate = eventInfo?.startDate || eventInfo?.start_date;
  const eventEndDate = eventInfo?.endDate || eventInfo?.end_date;
  const showEndDate = page.draft.showEndDate === true;
  const eventTickets = (eventInfo?.settings?.ticket_types || []).filter((ticket) => ticket.active !== false);
  const configuredAddons = eventInfo?.settings?.addons || eventInfo?.settings?.add_ons || eventInfo?.addons || [];
  const eventHasAddons = (Array.isArray(configuredAddons) && configuredAddons.length > 0)
    || eventTickets.some((ticket) => Array.isArray(ticket.addons || ticket.add_ons) && (ticket.addons || ticket.add_ons).length > 0);
  const eventPrices = eventTickets.map((ticket) => Number(ticket.price || 0));
  const standalonePrice = eventInfo?.settings?.price ?? eventInfo?.price ?? eventInfo?.ticket_price;
  const hasStandalonePrice = standalonePrice != null && standalonePrice !== '';
  const configuredPrices = eventPrices.length ? eventPrices : hasStandalonePrice ? [Number(standalonePrice)] : [];
  const paidPrices = configuredPrices.filter((price) => price > 0);
  const eventCurrency = eventTickets[0]?.currency || eventInfo?.currency || 'ARS';
  const priceLabel = configuredPrices.length === 0 ? 'A confirmar' : paidPrices.length === 0 ? 'Gratuito' : paidPrices.length < configuredPrices.length ? `Gratis y desde ${formatMoney(Math.min(...paidPrices), eventCurrency)}` : `Desde ${formatMoney(Math.min(...paidPrices), eventCurrency)}`;
  const eventLocation = previewLocation() || 'Ubicación a confirmar';
  const coverImage = page.draft.coverImage || eventInfo?.settings?.coverImage || eventInfo?.settings?.coverUrl || '';

  const collectionEditor = (title, key, fields, blank, addLabel) => {
    const items = page.draft[key];
    const shouldScroll = items.length > 3;
    return <div className="rounded-2xl border border-border-subtle bg-surface/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <p className="text-sm text-text-secondary">{items.length === 0 ? 'Todavía no agregaste ningún elemento.' : `${items.length} ${items.length === 1 ? 'elemento cargado' : 'elementos cargados'}.`}</p>
        <button type="button" onClick={() => addCollectionItem(key, blank)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand-primary/15 px-3 text-sm font-semibold text-brand-primary hover:bg-brand-primary/25 disabled:opacity-50"><span aria-hidden="true">＋</span>{addLabel}</button>
      </div>
      {items.length > 0 && <div className={`mt-3 space-y-3 ${shouldScroll ? 'max-h-[min(58vh,560px)] overflow-y-auto overscroll-contain pr-2' : ''}`}>
        {items.map((item, index) => {
          const itemKey = `${key}:${item.id || index}`;
          const collapsed = collapsedCollectionItems[itemKey] === true;
          const panelId = `${key}-item-panel-${index}`;
          const itemTitle = item.label || item.title || item.name || `${title} ${index + 1}`;
          return <article key={item.id || index} className="rounded-xl border border-border-subtle bg-background/50 p-3">
            <div className="flex items-center justify-between gap-3">
              <button type="button" aria-expanded={!collapsed} aria-controls={panelId} aria-label={`${collapsed ? 'Expandir' : 'Contraer'} ${itemTitle}`} onClick={() => setCollapsedCollectionItems((current) => ({ ...current, [itemKey]: !current[itemKey] }))} className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-3 rounded-lg text-left hover:text-text-primary">
                <span className="min-w-0 truncate text-sm font-semibold text-text-primary">{itemTitle}</span>
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-text-muted transition-transform ${collapsed ? '' : 'rotate-180'}`} />
              </button>
              <button type="button" onClick={() => removeCollectionItem(key, index)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-text-muted hover:bg-semantic-error/10 hover:text-danger"><Trash2 size={14} />Quitar</button>
            </div>
            <div id={panelId} className={`${collapsed ? 'hidden' : 'grid'} gap-3 pt-3 sm:grid-cols-2`}>
              {fields.map(([field, label, type, options]) => type === 'location' ? <div key={field} className={`${inputLabel} sm:col-span-2`}>
                <span>{label}</span><MapSearch initialValue={item.address || ''} ariaLabel={label} onSelectLocation={(lat, lng, address) => updateCollection(key, index, { address, lat: Number(lat), lng: Number(lng) })} onInvalidateSelection={() => { if (item.address || item.lat != null || item.lng != null) updateCollection(key, index, { address: '', lat: null, lng: null }); }} />
                {item.address && <p className="mt-1 text-xs text-text-muted">Ubicación elegida: {item.address}</p>}
              </div> : <label key={field} className={`${inputLabel} ${type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                <span>{label}</span>{type === 'select' ? <select className={inputClass} value={item[field] || options[0][0]} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
                  : type === 'textarea' ? <textarea className={`${inputClass} min-h-20`} value={item[field] || ''} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })} />
                    : type === 'checkbox' ? <span className="flex min-h-10 items-center gap-2 text-sm text-text-primary"><input type="checkbox" checked={item[field] !== false} onChange={(event) => updateCollection(key, index, { [field]: event.target.checked })} className="h-4 w-4 accent-brand-primary" />Mostrar en la página</span>
                      : <input className={inputClass} type={type || 'text'} step={type === 'number' ? 'any' : undefined} value={item[field] ?? ''} onChange={(event) => updateCollection(key, index, { [field]: event.target.value })} />}
              </label>)}
            </div>
          </article>;
        })}
      </div>}
    </div>;
  };

  const previewPanel = <>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3"><div><h2 className="font-bold text-text-primary">Vista previa</h2><p className="mt-0.5 text-xs text-text-secondary">Así se verá tu página para el público.</p></div><div className="inline-flex rounded-lg border border-border-subtle bg-background p-1 text-xs"><button type="button" aria-pressed={previewDevice === 'desktop'} onClick={() => setPreviewDevice('desktop')} className={`rounded-md px-2.5 py-1.5 ${previewDevice === 'desktop' ? 'bg-surface text-text-primary' : 'text-text-secondary'}`}>Escritorio</button><button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')} className={`rounded-md px-2.5 py-1.5 ${previewDevice === 'mobile' ? 'bg-surface text-text-primary' : 'text-text-secondary'}`}>Móvil</button></div></div>
    <div className={`mx-auto overflow-hidden ${previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'}`}>
      <PublicEventInfoContent embedded previewOnly page={{ event: {
        name: eventName, organizationName: eventInfo?.organization?.name || eventInfo?.organization_name || '',
        description: page.draft.publicDescription || eventInfo?.description || '', startDate: eventDate,
        endDate: showEndDate ? eventEndDate : null, showEndDate, location: eventLocation,
        coverImage: assetUrl(coverImage), coverPosition: page.draft.coverPosition, ticketTypes: eventTickets, price: standalonePrice ?? null,
        currency: eventCurrency, hasAddons: eventHasAddons,
      }, schedule: page.draft.schedule || [], route: page.draft.route, points: (page.draft.points || []).filter((point) => point.visible !== false),
      contacts: (page.draft.contacts || []).filter((contact) => contact.visible !== false),
      announcements: (page.draft.announcements || []).filter((notice) => notice.status === 'PUBLISHED'),
      }} branding={{ logo: assetUrl(effectiveLogo), theme: effectiveTheme }} />
      <section className="border-t border-border bg-background p-4 text-text-primary"><p className="text-xs font-semibold text-brand-primary">Inscripción integrada</p><h3 className="mt-1 font-bold">{registrationMode === 'quick' ? 'Compra rápida' : registrationMode === 'basic' ? 'Registro básico' : 'Formulario personalizado'}</h3><p className="mt-1 text-xs leading-5 text-text-secondary">{registrationMode === 'custom' ? 'El formulario que estás configurando aparecerá aquí en la página publicada.' : registrationMode === 'quick' ? 'El participante elegirá una entrada y completará los datos mínimos.' : 'El participante completará el registro básico.'}</p>
        {registrationMode === 'custom' && previewFields.length > 0 ? <div className="mt-3 space-y-5">{(registrationPreviewSchema?.sections || []).map((section, sectionIndex) => <section key={section.id || sectionIndex} className="border-t border-border-subtle pt-4"><h4 className="font-semibold">{section.title}</h4>{section.description && <div className="ql-render mt-2 text-sm text-text-secondary" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(section.description) }} />}{(section.fields || []).filter((field) => evaluateFieldLogic(field.logic, {})).map((field, fieldIndex) => <div key={field.id || field.key || fieldIndex} className="mt-4"><RegistrationField field={field} disabled showSystemBadge={false} /></div>)}</section>)}</div> : <div className="mt-3 divide-y divide-border-subtle text-xs text-text-secondary">{['Nombre y apellido', 'Correo electrónico', ...(registrationMode === 'basic' ? ['Teléfono'] : []), ...(registrationMode === 'quick' ? ['Tipo de entrada'] : ['Documento'])].map((label) => <p key={label} className="py-2">{label}</p>)}</div>}
        <button type="button" disabled className="mt-4 w-full rounded-xl px-4 py-3 text-sm font-semibold text-white opacity-75" style={{ backgroundColor: effectiveTheme.primary }}>{registrationMode === 'quick' ? 'Comprar entrada' : registrationMode === 'basic' ? 'Inscribirme' : 'Enviar inscripción'} · vista previa</button><p className="mt-2 text-center text-[11px] text-text-muted">La vista previa no envía formularios ni inicia pagos.</p>
      </section>
    </div>
  </>;

  const tabs = [['information', 'Información'], ['registration', 'Inscripción'], ['preview', 'Vista previa']].filter(([tab]) => availableTabs.includes(tab));

  return <div className="flex min-h-screen bg-background"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 overflow-y-auto px-5 pb-28 pt-5 md:px-7">
    <div className="mx-auto grid min-h-[calc(100vh-2.5rem)] max-w-[1680px] grid-cols-1 items-start">
    <div className="min-w-0">
    <header className="mb-3 flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold tracking-tight text-text-primary md:text-[28px]">Página pública</h1>{canManageInformation && <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${page.isPublished ? 'bg-brand-primary/15 text-brand-primary' : 'bg-amber-500/15 text-amber-300'}`}><span className={`h-1.5 w-1.5 rounded-full ${page.isPublished ? 'bg-brand-primary' : 'bg-amber-300'}`} />{page.isPublished ? 'Publicada' : 'Borrador'}</span>}</div><p className="mt-1 text-sm text-text-secondary">{eventName}</p></div>
      {canManageInformation && activeTab !== 'preview' && <button type="button" onClick={() => { setAppearanceOpen(true); setEditorSection('presentation'); setEditorModalOpen(true); selectTab('information'); }} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover"><Palette size={15} />Editar diseño</button>}
    </header>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
    <nav aria-label="Configuración de la página pública" className="mb-3 flex gap-1 overflow-x-auto border-b border-border-subtle">
      {tabs.map(([tab, label]) => <button key={tab} type="button" aria-current={activeTab === tab ? 'page' : undefined} onClick={() => selectTab(tab)} className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold transition-colors ${activeTab === tab ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>{label}{tab === 'registration' && formDirty && <span role="status" aria-label="Cambios sin guardar" className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />}</button>)}
    </nav>
    {canManageInformation && <section aria-label="Información del evento" hidden={activeTab !== 'information'} className="min-w-0">
    <PublicEventLinkPanel slug={eventSlug} status={eventStatus} compact />
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {editorSections.map(([section, label, description], index) => <button key={section} type="button" onClick={() => { setEditorSection(section); setEditorModalOpen(true); }} className="group flex min-h-24 items-start gap-3 rounded-2xl border border-border-subtle bg-surface/50 p-4 text-left transition hover:border-brand-primary/60 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-primary/10 text-sm font-bold text-brand-primary">{index + 1}</span>
        <span><span className="block text-sm font-semibold text-text-primary">{label}</span><span className="mt-1 block text-xs text-text-muted">{description}</span><span className="mt-3 block text-xs font-semibold text-brand-primary">Configurar →</span></span>
      </button>)}
    </div>
    {editorModalOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorModalOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="public-page-editor-title" className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl shadow-black/50">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border-subtle px-5 py-4 sm:px-7">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">Configuración de página pública</p><h2 id="public-page-editor-title" className="mt-1 text-xl font-bold text-text-primary">{activeEditorSection?.[1]}</h2><p className="mt-1 text-sm text-text-secondary">{activeEditorSection?.[2]}</p></div>
          <button type="button" onClick={() => setEditorModalOpen(false)} aria-label="Cerrar configuración" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border text-lg text-text-secondary transition hover:bg-surface-hover hover:text-text-primary">×</button>
        </header>
        {error && <p role="alert" className="mx-5 mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300 sm:mx-7">{error}</p>}
        {message && <p role="status" className="mx-5 mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300 sm:mx-7">{message}</p>}
        <div className="min-h-0 flex-1">

          <main className="min-h-0 overflow-y-auto p-4 sm:p-6">
        {editorSection === 'presentation' && <section role="tabpanel" aria-label="Presentación" className="min-w-0 rounded-3xl border border-border-subtle bg-surface/35 p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="text-lg font-bold text-text-primary">Presentación</h2><p className="text-xs text-text-secondary">Lo primero que verá el público en la página del evento.</p></div>
          <div className="mt-3 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.08fr)_minmax(280px,.92fr)]">
            <div className="space-y-3">
              <div className={`relative flex ${coverImage ? 'aspect-[3.65/1] min-h-32 cursor-grab touch-none active:cursor-grabbing' : 'min-h-24'} items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-surface`} onPointerDown={beginCoverDrag} onPointerMove={moveCoverDrag} onPointerUp={() => { coverDrag.current = null; }} onPointerCancel={() => { coverDrag.current = null; }} aria-label={coverImage ? 'Arrastrá la portada para ajustar el encuadre' : undefined}>
                {coverImage ? <img src={assetUrl(coverImage)} alt="Portada actual del evento" draggable="false" className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover" style={{ objectPosition: `${page.draft.coverPosition?.x ?? 50}% ${page.draft.coverPosition?.y ?? 50}%` }} /> : <div className="px-5 text-center"><ImageUp size={24} className="mx-auto text-text-muted" /><p className="mt-2 text-sm text-text-secondary">Todavía no hay portada</p></div>}
                {coverImage && <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />}
              </div>
              {coverImage && <div className="grid gap-x-4 gap-y-2 rounded-lg border border-border-subtle bg-surface/60 p-3 sm:grid-cols-2"><p className="sm:col-span-2 text-xs text-text-secondary">Arrastrá la imagen para encuadrarla. También podés ajustar la posición con estos controles.</p>{[['x', 'Horizontal'], ['y', 'Vertical']].map(([axis, label]) => <label key={axis} className="flex items-center gap-3 text-xs text-text-secondary">{label}<input type="range" min="0" max="100" value={page.draft.coverPosition?.[axis] ?? 50} onChange={(event) => setCoverPosition(axis, event.target.value)} className="min-w-0 flex-1 accent-brand-primary" aria-label={`Posición ${label.toLowerCase()} de portada`} /><span className="w-8 text-right tabular-nums">{page.draft.coverPosition?.[axis] ?? 50}%</span></label>)}</div>}
              <div className="flex flex-wrap items-center gap-3"><label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover"><ImageUp size={16} />{uploadingCover ? 'Subiendo portada…' : coverImage ? 'Cambiar portada desde tu PC' : 'Subir portada desde tu PC'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/avif" className="sr-only" onChange={uploadCover} disabled={uploadingCover} /></label>{coverImage && <button type="button" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-hover hover:text-danger" onClick={() => setPage((current) => ({ ...current, draft: { ...current.draft, coverImage: '' } }))}><Trash2 size={15} />Quitar portada</button>}<p className="text-xs text-text-muted">JPG, PNG, WebP, GIF, HEIC o AVIF · hasta 5 MB</p></div>
            </div>
            <div className="space-y-3">
              <div><p className="text-xs font-medium text-text-secondary">Título del evento</p><p className="mt-1 text-base font-semibold text-text-primary">{eventName}</p><p className="mt-1 text-xs text-text-muted">Se modifica desde los datos generales del evento.</p></div>
              <label className={inputLabel}>Descripción pública<textarea className={`${inputClass} min-h-28`} maxLength={10000} value={page.draft.publicDescription || ''} onChange={(event) => setPage((current) => ({ ...current, draft: { ...current.draft, publicDescription: event.target.value } }))} placeholder="Contales qué hace especial este evento…" /></label>
            </div>
          </div>
          <div className="mt-3 grid gap-3 border-t border-border-subtle pt-3 sm:grid-cols-3">
            <div className="flex min-w-0 items-start gap-2"><CalendarDays size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div><p className="text-xs text-text-muted">Fecha</p><p className="mt-1 text-sm text-text-primary">{eventDate ? `${new Date(eventDate).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}${eventEndDate ? ` – ${new Date(eventEndDate).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}` : 'A confirmar'}</p>{eventEndDate && <label className="mt-2 flex items-center gap-2 text-xs text-text-secondary"><input type="checkbox" checked={showEndDate} onChange={(event) => setPage((current) => ({ ...current, draft: { ...current.draft, showEndDate: event.target.checked } }))} />Mostrar fecha de finalización en la página pública</label>}</div></div>
            <div className="flex min-w-0 items-start gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div className="min-w-0 flex-1"><p className="mb-1 text-xs text-text-muted">Ubicación y punto de salida</p><MapSearch initialValue={page.draft.route?.waypoints?.[0]?.address || page.draft.publicLocation || ''} ariaLabel="Ubicación del evento" onSelectLocation={selectPublicLocation} onInvalidateSelection={clearPublicLocation} /><p className="mt-1 text-xs text-text-muted">Al elegirla, se marca como SALIDA en el mapa del evento.</p></div></div>
            <div className="flex min-w-0 items-start gap-2"><Ticket size={16} className="mt-0.5 shrink-0 text-brand-primary" /><div><p className="text-xs text-text-muted">Precio de entrada</p><p className="mt-1 text-sm font-semibold text-text-primary">{priceLabel}</p>{eventHasAddons && <p className="mt-1 text-xs text-text-secondary">No incluye adicionales.</p>}</div></div>
          </div>
        <section id="public-page-presentation" className="scroll-mt-24 border-b border-border-subtle py-4">
          <div className="flex items-start justify-between gap-3"><span><span className="flex items-center gap-2 font-semibold text-text-primary"><Palette size={17} className="text-brand-primary" />Diseño y marca</span><span className="mt-1 block text-sm text-text-secondary">Logo y colores del evento. Se usan los valores de la organización si no los personalizás.</span></span></div>
          <div className="mt-4 grid gap-5 lg:grid-cols-2"><div className="space-y-3"><label className={inputLabel}>Logo propio del evento (URL)<input className={inputClass} value={appearance.logo_url} onChange={(event) => { setAppearance((current) => ({ ...current, logo_url: event.target.value })); setAppearanceDirty((current) => ({ ...current, logo: true })); }} placeholder={organizationBranding.logo_url || organizationBranding.logoUrl ? 'Se usa el logo de la organización' : 'Pegá una URL HTTPS'} /></label><label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10"><ImageUp size={16} />{uploadingLogo ? 'Subiendo…' : 'Subir logo'}<input type="file" accept="image/*" className="sr-only" onChange={uploadLogo} disabled={uploadingLogo} /></label>{effectiveLogo && <img src={assetUrl(effectiveLogo)} alt="Vista previa del logo" className="h-14 max-w-full object-contain object-left" />}</div>
            <div className="grid gap-3 sm:grid-cols-3">{[['primary','Principal'],['secondary','Secundario'],['accent','Acento']].map(([key,label]) => <label key={key} className={inputLabel}><span>{label}</span><input aria-label={`Color ${label}`} type="color" value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-border bg-background p-1" /><input className={inputClass} aria-label={`Código color ${label}`} value={effectiveTheme[key]} onChange={(event) => updateAppearanceColor(key,event.target.value)} /></label>)}</div>
          </div><div className="mt-4 flex justify-end"><Button variant="secondary" onClick={saveAppearance} disabled={savingAppearance || uploadingLogo || (!appearanceDirty.logo && appearanceDirty.theme.length === 0)}>{savingAppearance ? 'Guardando…' : <><Save size={15} />Guardar diseño</>}</Button></div>
        </section></section>}

        {(editorSection === 'schedule' || editorSection === 'route') && <section role="tabpanel" aria-label={editorSection === 'schedule' ? 'Horarios' : 'Recorrido y puntos'} className="min-w-0 rounded-3xl border border-border-subtle bg-surface/35 p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">{editorSection === 'schedule' ? <><h2 className="font-semibold text-text-primary">Horarios importantes</h2><p className="text-xs text-text-secondary">Agregá los horarios que el público necesita conocer.</p></> : <><h2 className="font-semibold text-text-primary">Recorrido y puntos</h2><p className="text-xs text-text-secondary">Definí los puntos y calculá el recorrido desde esta misma pestaña.</p></>}</div>
          {editorSection === 'schedule' && <><div id="public-page-schedule" className="scroll-mt-24 mt-4"><Clock3 size={15} className="mr-2 inline text-brand-primary" /><span className="text-sm font-semibold text-text-primary">Programación</span></div>
          {collectionEditor('Programación', 'schedule', [['label', 'Título', 'text'], ['time', 'Hora', 'text'], ['description', 'Descripción', 'textarea']], { label: '', time: '', description: '' }, 'Agregar horario')}</>}
          {editorSection === 'route' && <section id="public-page-route" className="scroll-mt-24 mt-4 border-t border-border-subtle pt-4">
            <p className="mb-3 text-sm text-text-secondary">Usá el campo <strong>Tipo</strong> para definir Salida, Llegada, Parada de recorrido o Encuentro. Todo se completa aquí.</p>
            {collectionEditor('Puntos del recorrido y encuentro', 'points', [['name', 'Nombre', 'text'], ['type', 'Tipo', 'select', [['departure','Salida'],['arrival','Llegada'],['route_stop','Parada de recorrido'],['meeting','Encuentro'],['rest','Descanso'],['hydration','Hidratación'],['medical','Asistencia médica'],['bathroom','Baño'],['food','Comida'],['information','Información'],['other','Otro']]], ['address','Ubicación','location'], ['schedule','Horario opcional','text'], ['publicDescription','Descripción pública','textarea'], ['visible','Visible al público','checkbox']], { name: '', type: 'information', address: '', lat: null, lng: null, schedule: '', publicDescription: '', visible: true }, 'Agregar punto')}
            <PublicRouteEditor route={page.draft.route} points={page.draft.points || []} onCalculate={calculateRoute} busy={busy} />
          </section>}
        </section>}

        {editorSection === 'contacts' && <section role="tabpanel" aria-label="Contactos y avisos" id="public-page-contacts" className="min-w-0 rounded-3xl border border-border-subtle bg-surface/35 p-4 shadow-sm sm:p-6"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="font-semibold text-text-primary">Contactos y avisos</h2><p className="text-xs text-text-secondary">Canales oficiales y mensajes importantes para los participantes.</p></div><div className="mt-2 grid gap-x-8 lg:grid-cols-2"><div>{collectionEditor('Contactos oficiales', 'contacts', [['label','Nombre o etiqueta','text'], ['type','Tipo','select', [['coordination','Coordinación'],['medical','Médico'],['emergency','Emergencias'],['information','Información'],['other','Otro']]], ['phone','Teléfono, WhatsApp o canal oficial','text'], ['description','Descripción opcional','textarea'], ['visible','Visible al público','checkbox']], { label: '', type: 'information', phone: '', description: '', visible: true }, 'Agregar contacto')}</div><div>{collectionEditor('Avisos', 'announcements', [['title','Título','text'], ['message','Mensaje','textarea'], ['status','Estado','select', [['DRAFT','Borrador'],['PUBLISHED','Publicado al publicar la página'],['ARCHIVED','Archivado']]], ['expiresAt','Vence en (opcional)','datetime-local']], { title: '', message: '', status: 'DRAFT', expiresAt: '' }, 'Agregar aviso')}</div></div></section>}

        {editorSection === 'publication' && <section role="tabpanel" aria-label="Publicar" id="public-page-publication" className="min-w-0 rounded-3xl border border-border-subtle bg-surface/35 p-4 shadow-sm sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-semibold text-text-primary">Publicación</h2><p className="mt-1 text-xs text-text-secondary">Revisá el borrador y elegí cuándo publicarlo.</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${page.isPublished ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'}`}>{page.isPublished ? 'PUBLICADA' : 'BORRADOR'}</span></div><div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">{page.isPublished && page.draftRevision !== page.publishedRevision && <span className="font-semibold text-amber-300">Hay cambios del borrador sin publicar.</span>}{page.publishedAt && <span className="text-text-muted">Última publicación: {new Date(page.publishedAt).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}</span>}</div><label className="mt-3 flex items-center justify-between gap-4 border-y border-border-subtle py-3"><span><span className="block text-sm font-semibold text-text-primary">Mostrar en Explorar eventos</span><span className="mt-0.5 block text-xs text-text-secondary">Los eventos existentes quedan ocultos hasta que actives esta opción.</span></span><input type="checkbox" checked={discoverable} disabled={savingDiscovery} onChange={(event) => saveDiscovery(event.target.checked)} className="h-5 w-5 shrink-0 accent-brand-primary" /></label><p className="mt-2 text-[11px] leading-5 text-text-muted">El borrador se puede guardar sin publicar. La inscripción y la aparición en Explorar se controlan por separado.</p></section>}
          </main>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6"><div className="hidden min-w-0 text-xs text-text-muted sm:block">{busy ? 'Guardando cambios…' : message || 'Los cambios se guardan en el borrador hasta que publiques.'}</div><div className="ml-auto flex flex-wrap items-center gap-2"><Button variant="secondary" onClick={save} disabled={busy}><Save size={16} /> Guardar borrador</Button><Button onClick={publish} disabled={busy}><Send size={16} /> Publicar página</Button>{page.isPublished && <Button variant="secondary" onClick={unpublish} disabled={busy}><Trash2 size={16} /> Despublicar</Button>}</div></div>
      </div>
    </div>}
    </section>}
    <section aria-label="Inscripción del evento" hidden={activeTab !== 'registration'} className="min-w-0">
      {registrationMode === 'custom' ? <EventFormBuilderPage embedded onDirtyChange={setFormDirty} /> : <div className="mx-auto max-w-3xl py-6"><p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">{registrationMode === 'quick' ? 'Compra rápida' : 'Registro básico'}</p><h2 className="mt-2 text-2xl font-bold text-text-primary">{registrationMode === 'quick' ? 'La inscripción se realiza con la compra de una entrada' : 'El registro usa los datos básicos de IdentifiKte'}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">{registrationMode === 'quick' ? 'No necesitás diseñar un formulario. Los participantes eligen una entrada y completan los datos necesarios para comprar.' : 'No necesitás crear un formulario personalizado. IdentifiKte solicita automáticamente la información necesaria para identificar la inscripción.'}</p>{registrationMode === 'quick' && <a href={`/event/${eventId}/settings?tab=tickets`} className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-brand-primary px-4 text-sm font-semibold text-background hover:brightness-110">Configurar entradas y precios</a>}<p className="mt-5 border-t border-border-subtle pt-4 text-xs text-text-muted">El formulario personalizado se puede activar desde la configuración del evento.</p></div>}
    </section>
    </div>
    {activeTab === 'preview' && <section aria-label="Vista previa completa de la página pública" className="mx-auto w-full max-w-5xl overflow-hidden rounded-xl border border-border bg-surface shadow-xl shadow-black/10"><div className="max-h-[calc(100vh-8rem)] overflow-y-auto">{previewPanel}</div></section>}
    </div>
  </main></div>;
}
