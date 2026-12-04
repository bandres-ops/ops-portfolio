import cardArtwork from '@identifikte/card-artwork';
import cardData from '@identifikte/card-data';
import CardSettingsForm from '../features/cards/CardSettingsForm';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Layers3, Plus, Save, Send, Trash2, Undo2, Redo2 } from 'lucide-react';
import api from '../services/api';
import CardLayoutRenderer from '../features/cards/CardLayoutRenderer';
import { cardElementSchema, cardLayoutSchema, newElement, premiumDarkCardLayout, premiumLightCardLayout } from '../features/cards/cardLayout';
import { resizeCardCanvas, resizeCardElement } from '../features/cards/cardLayoutEditing';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { Sidebar } from '../components/layout/Sidebar';

const message = (error) => {
  const apiError = error?.response?.data?.error;
  if (apiError?.message && apiError.message !== 'Error interno del servidor') {
    if (apiError.code === 'VALIDATION_ERROR' && Array.isArray(apiError.details) && apiError.details[0]?.message) {
      return apiError.details[0].message;
    }
    return apiError.message;
  }
  if (apiError?.code === 'INTERNAL_ERROR') {
    return 'No pudimos completar la acción. Volvé a intentarlo; si continúa, compartí el código INTERNAL_ERROR con soporte.';
  }
  if (error?.response?.status >= 500) {
    return 'No pudimos completar la acción ahora. Volvé a intentarlo en unos minutos; si continúa, contactá a Soporte desde el menú lateral.';
  }
  return error?.response?.data?.message || error?.message || 'No pudimos completar la acción.';
};
const sampleData = { organization: { name: 'Organización de ejemplo', logo: null }, participant: { fullName: 'Nombre de participante', document_number: '36.452.789', emergency_contact_name: 'Ana González', emergency_contact_phone: '+54 9 11 5678-1234' }, card: { cardNumber: '000123' }, credential: { qr: null } };
const backgroundPresets = [
  { label: 'Nieve', color: '#ffffff' },
  { label: 'Marfil', color: '#f4f0e6' },
  { label: 'Azul noche', color: '#102a43' },
  { label: 'Bosque', color: '#123b35' },
  { label: 'Vino', color: '#482333' },
  { label: 'Pizarra', color: '#273449' },
];
const elementLabels = { TEXT: 'Texto libre', DYNAMIC_TEXT: 'Dato del participante', IMAGE: 'Logo de la organización', QR: 'Código QR', SHAPE: 'Forma decorativa' };
const templateStatusLabels = { DRAFT: 'Borrador', ACTIVE: 'Publicada', ARCHIVED: 'Archivada' };
const templateStatusLabel = (status) => templateStatusLabels[status] || 'Estado no disponible';
const nextTemplateName = (templates, preferredName = 'Carnet') => {
  const existingNames = new Set(templates.map((item) => item.name));
  if (!existingNames.has(preferredName)) return preferredName;
  let number = 2;
  while (existingNames.has(`${preferredName} ${number}`)) number += 1;
  return `${preferredName} ${number}`;
};

const templatePresets = [
  { key: 'light', title: 'Esencial claro', description: 'Marfil y verde bosque. QR al frente; reverso con datos útiles y marca Identifikte grabada en tono suave.', layout: premiumLightCardLayout(), colors: ['#f4f0e6', '#174d3e', '#b58d43'] },
  { key: 'dark', title: 'Noche esmeralda', description: 'Carbón y esmeralda. QR al frente; reverso con datos útiles y marca Identifikte integrada al fondo.', layout: premiumDarkCardLayout(), colors: ['#10151c', '#083a31', '#13c981'] },
];

const relativeLuminance = (hex) => {
  const channels = hex.match(/[a-f\d]{2}/gi)?.map((part) => Number.parseInt(part, 16) / 255) || [1, 1, 1];
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
};

const contrastRatio = (first, second) => {
  const values = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

export default function CardTemplatesPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [templates, setTemplates] = useState([]);
  const [template, setTemplate] = useState(null);
  const [layout, setLayout] = useState(null);
  const [name, setName] = useState('');
  const [sideName, setSideName] = useState('front');
  const [selectedId, setSelectedId] = useState(null);
  const [zoom, setZoom] = useState(6);
  const [snap, setSnap] = useState(true);
  const [guides, setGuides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [presetPickerOpen, setPresetPickerOpen] = useState(false);
  const [presetPickerMode, setPresetPickerMode] = useState('create');
  const [branding, setBranding] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const capabilities = useRef(null);
  const stage = useRef(null);
  const gesture = useRef(null);
  const selected = useMemo(() => layout?.[sideName]?.elements.find((element) => element.id === selectedId) || null, [layout, sideName, selectedId]);
  const loadTemplates = useCallback(async () => {
    const response = await api.get('/api/organization/card-templates');
    setTemplates(response.data.data.templates || []);
  }, []);
  useEffect(() => { loadTemplates().catch((e) => setError(message(e))); }, [loadTemplates]);
  useEffect(() => { api.get('/api/organization/branding').then((response) => setBranding(response.data.data?.branding || null)).catch(() => {}); }, []);
  const applyLayout = (next) => {
    setPast((items) => [...items.slice(-49), layout]); setFuture([]); setLayout(next);
  };
  const updateCurrent = (change) => {
    if (!layout) return;
    const next = structuredClone(layout);
    change(next);
    setLayout(next);
  };
  const setBackgroundColor = (color) => updateCurrent((next) => {
    const backgroundColor = color.toLowerCase();
    const textColor = relativeLuminance(backgroundColor) > 0.179 ? '#17202a' : '#ffffff';
    next[sideName].background.color = color;
    next[sideName].elements = next[sideName].elements.map((element) => {
      const onBadge = next[sideName].elements.find(background => background.type === 'SHAPE' && background.data.shape === 'RECTANGLE' && background.style.fill && background.z_index < element.z_index && element.x_mm >= background.x_mm && element.y_mm >= background.y_mm && element.x_mm + element.width_mm <= background.x_mm + background.width_mm && element.y_mm + element.height_mm <= background.y_mm + background.height_mm);
      if (onBadge && ['TEXT', 'DYNAMIC_TEXT'].includes(element.type)) {
        const foreground = relativeLuminance(onBadge.style.fill) > .179 ? '#17202a' : '#ffffff';
        return contrastRatio(element.style.color, onBadge.style.fill) < 4.5 ? { ...element, style: { ...element.style, color: foreground } } : element;
      }
      if (!['TEXT', 'DYNAMIC_TEXT'].includes(element.type)) return element;
      const currentColor = element.style.color.toLowerCase();
      if (currentColor !== '#17202a' && currentColor !== '#ffffff') return element;
      if (contrastRatio(currentColor, backgroundColor) < 4.5) {
        return { ...element, style: { ...element.style, color: textColor } };
      }
      return element;
    });
  });
  const openTemplate = async (id) => {
    setBusy(true); setError('');
    try {
      const response = await api.get(`/api/organization/card-templates/${id}`);
      setTemplate(response.data.data); setName(response.data.data.name); setLayout(response.data.data.draft_layout);
      setPast([]); setFuture([]); setSideName('front'); setSelectedId(null); setNotice('');
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const ensureCapabilities = async (candidate) => {
    const elements = [...candidate.front.elements, ...(candidate.back?.elements || [])];
    if (!elements.some(item => cardArtwork.artworkShapes.includes(item.data.shape) || item.data.role_label !== undefined)) return;
    try {
      if (!capabilities.current || capabilities.current.artworkVersion < 2) capabilities.current = (await api.get('/api/organization/card-templates/capabilities')).data.data;
      if (capabilities.current?.artworkVersion >= 2) return;
    } catch { /* An older API can briefly coexist with the new frontend during deployment. */ }
    throw new Error('El servicio de carnets se está actualizando. Volvé a intentar en unos instantes.');
  };
  const createTemplate = async (presetKey) => {
    const preset = templatePresets.find((item) => item.key === presetKey);
    if (!preset) return;
    if (presetPickerMode === 'apply') {
      applyLayout(resizeCardCanvas(preset.layout, layout.width_mm, layout.height_mm));
      setPresetPickerOpen(false); setPresetPickerMode('create'); setSideName('front'); setSelectedId(null);
      setNotice(`Se aplicó ${preset.title} al borrador. Guardalo para conservar el diseño.`);
      return;
    }
    setBusy(true); setError('');
    try {
      const layout = preset.key === 'light' ? premiumLightCardLayout() : premiumDarkCardLayout();
      await ensureCapabilities(layout);
      const response = await api.post('/api/organization/card-templates', { name: nextTemplateName(templates, preset.title), layout });
      setPresetPickerOpen(false);
      await loadTemplates(); await openTemplate(response.data.data.id);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const save = async () => {
    const valid = cardLayoutSchema.safeParse(layout);
    if (!valid.success) { setError(valid.error.issues[0]?.message || 'El diseño no es válido.'); return; }
    setBusy(true); setError('');
    try {
      await ensureCapabilities(valid.data);
      const response = await api.patch(`/api/organization/card-templates/${template.id}`, { name, layout: valid.data });
      setTemplate((current) => ({ ...current, ...response.data.data, versions: current.versions }));
      setLayout(valid.data); await loadTemplates(); setNotice('Borrador guardado.'); return true;
    } catch (e) { setError(message(e)); return false; } finally { setBusy(false); }
  };
  const publish = async () => {
    if (!await save()) return;
    setBusy(true); setError('');
    try {
      const response = await api.post(`/api/organization/card-templates/${template.id}/publish`, {});
      setTemplate((current) => ({ ...current, active_version_id: response.data.data.id, active_version_number: response.data.data.version_number, status: 'ACTIVE', versions: [response.data.data, ...(current.versions || [])] }));
      await loadTemplates(); setNotice(`Versión ${response.data.data.version_number} publicada.`);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const archive = async () => {
    setBusy(true); setError('');
    try { await api.post(`/api/organization/card-templates/${template.id}/archive`, {}); await loadTemplates(); setTemplate(null); setLayout(null); }
    catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const removeTemplate = async (item) => {
    if (!(await confirm({
      title: 'Eliminar plantilla',
      description: `¿Eliminar la plantilla «${item.name}»? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      confirmVariant: 'destructive',
    }))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.delete(`/api/organization/card-templates/${item.id}`);
      await loadTemplates();
      setNotice(`Se eliminó la plantilla «${item.name}».`);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const archiveTemplate = async (item) => {
    if (!(await confirm({
      title: 'Archivar plantilla',
      description: `¿Archivar la plantilla «${item.name}»? Se conservarán su versión y los carnets asociados.`,
      confirmLabel: 'Archivar',
    }))) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.post(`/api/organization/card-templates/${item.id}/archive`, {});
      await loadTemplates();
      setNotice(`Se archivó la plantilla «${item.name}».`);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const add = (type) => {
    const element = newElement(type, 8, 8);
    element.width_mm = Math.min(element.width_mm, layout.width_mm);
    element.height_mm = Math.min(element.height_mm, layout.height_mm);
    element.x_mm = Math.max(0, Math.min(element.x_mm, layout.width_mm - element.width_mm));
    element.y_mm = Math.max(0, Math.min(element.y_mm, layout.height_mm - element.height_mm));
    if (element.type === 'QR') { element.width_mm = 16; element.height_mm = 16; element.x_mm = Math.max(0, Math.min(66, layout.width_mm - 16)); element.y_mm = Math.max(0, Math.min(17, layout.height_mm - 16)); }
    if (element.type === 'IMAGE') { element.width_mm = 16; element.height_mm = 16; }
    const parsed = cardElementSchema.safeParse(element);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || 'Elemento inválido.'); return; }
    applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: [...layout[sideName].elements, parsed.data] } }); setSelectedId(element.id);
  };
  const mutateSelected = (mutator) => applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: layout[sideName].elements.map((element) => {
    if (element.id !== selectedId) return element;
    const updated = mutator(element);
    return updated.type === 'IMAGE' ? { ...updated, height_mm: updated.width_mm } : updated;
  }) } });
  const changeDimension = (key, value) => {
    if (!Number.isFinite(value)) return;
    mutateSelected((item) => {
      const next = { ...item };
      if (key === 'x_mm' || key === 'y_mm') {
        const limit = key === 'x_mm' ? layout.width_mm - item.width_mm : layout.height_mm - item.height_mm;
        next[key] = Math.max(0, Math.min(limit, value));
      } else if (item.type === 'QR' || item.type === 'IMAGE') {
        next.width_mm = next.height_mm = Math.max(item.type === 'QR' ? 16 : 1, Math.min(value, layout.width_mm - item.x_mm, layout.height_mm - item.y_mm));
      } else {
        const limit = key === 'width_mm' ? layout.width_mm - item.x_mm : layout.height_mm - item.y_mm;
        next[key] = Math.max(1, Math.min(limit, value));
      }
      return next;
    });
  };
  const removeSelected = () => { if (selected) { applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: layout[sideName].elements.filter((element) => element.id !== selectedId) } }); setSelectedId(null); } };
  const duplicateSelected = () => { if (selected) { const copy = { ...structuredClone(selected), id: crypto.randomUUID(), x_mm: Math.min(layout.width_mm - selected.width_mm, selected.x_mm + 3), y_mm: Math.min(layout.height_mm - selected.height_mm, selected.y_mm + 3), z_index: Math.max(...layout[sideName].elements.map((item) => item.z_index), 0) + 1 }; applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: [...layout[sideName].elements, copy] } }); setSelectedId(copy.id); } };
  const reorder = (direction) => { if (!selected) return; const elements = [...layout[sideName].elements].sort((a, b) => a.z_index - b.z_index); const index = elements.findIndex((item) => item.id === selectedId); const target = Math.max(0, Math.min(elements.length - 1, index + direction)); [elements[index], elements[target]] = [elements[target], elements[index]]; applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: elements.map((item, i) => ({ ...item, z_index: (i + 1) * 10 })) } }); };
  const undo = () => { if (!past.length) return; const previous = past.at(-1); setFuture((items) => [layout, ...items]); setPast((items) => items.slice(0, -1)); setLayout(previous); if (!previous.back) setSideName('front'); };
  const redo = () => { if (!future.length) return; setPast((items) => [...items, layout]); setLayout(future[0]); if (!future[0].back) setSideName('front'); setFuture((items) => items.slice(1)); };
  const point = (event) => { const rect = stage.current.getBoundingClientRect(); return { x: (event.clientX - rect.left) * ((layout.width_mm + 2 * layout.bleed_mm) / rect.width) - layout.bleed_mm, y: (event.clientY - rect.top) * ((layout.height_mm + 2 * layout.bleed_mm) / rect.height) - layout.bleed_mm }; };
  const startGesture = (event, element, mode) => {
    event.preventDefault(); stage.current.setPointerCapture?.(event.pointerId);
    const p = point(event); gesture.current = { id: element.id, mode, start: p, before: structuredClone(layout), item: structuredClone(element) };
  };
  const moveGesture = (event) => {
    const current = gesture.current; if (!current) return;
    const p = point(event); const dx = p.x - current.start.x; const dy = p.y - current.start.y;
    updateCurrent((next) => { next[sideName].elements = next[sideName].elements.map((element) => {
      if (element.id !== current.id) return element;
      const grid = (value) => snap ? Math.round(value * 2) / 2 : value;
      if (current.mode === 'move') return { ...element, x_mm: Math.max(0, Math.min(layout.width_mm - element.width_mm, grid(current.item.x_mm + dx))), y_mm: Math.max(0, Math.min(layout.height_mm - element.height_mm, grid(current.item.y_mm + dy))) };
      return resizeCardElement(current.item, dx, dy, layout, snap);
    }); });
  };
  const endGesture = () => {
    const completedGesture = gesture.current;
    if (!completedGesture) return;
    setPast((items) => [...items.slice(-49), completedGesture.before]);
    setFuture([]);
    gesture.current = null;
  };
  const setCanvasSize = (width, height) => {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 30 || height < 30 || width > 300 || height > 300 || width === height) return;
    applyLayout(resizeCardCanvas(layout, width, height));
  };
  const addDesignedBack = () => {
    const base = relativeLuminance(layout.front.background.color) > 0.5 ? premiumLightCardLayout() : premiumDarkCardLayout();
    const fitted = resizeCardCanvas(base, layout.width_mm, layout.height_mm);
    applyLayout({ ...layout, back: fitted.back });
    setSelectedId(null);
  };

  const roleElement = layout?.front.elements.find(item => item.data.field === 'participant.credential_role');
  const previewBranding = { ...branding, card_settings: { ...branding?.card_settings, contact_email: branding?.card_settings?.contact_email || 'correo@organizacion.org', contact_phone: branding?.card_settings?.contact_phone || '+54 9 11 1234-5678' } };
  const applyReferenceDesign = () => {
    const base = relativeLuminance(layout.front.background.color) > .5 ? premiumLightCardLayout(layout.orientation) : premiumDarkCardLayout(layout.orientation);
    const next = resizeCardCanvas(base, layout.width_mm, layout.height_mm);
    const nextRole = next.front.elements.find(item => item.data.field === 'participant.credential_role');
    if (roleElement?.data.role_label !== undefined) nextRole.data.role_label = roleElement.data.role_label;
    applyLayout(next); setSideName('front'); setSelectedId(null);
    setNotice('Diseño de referencia aplicado al borrador. Guardá y publicá para usarlo en nuevos PDFs.');
  };

  return <div className="flex h-screen overflow-hidden bg-background text-text-primary">
    <Sidebar className="z-10" />
    <main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
    <div className="mx-auto max-w-[1500px]">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-6"><div className="min-w-0"><h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">Diseño de carnets</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Diseñá carnets de calidad profesional, adaptables a la identidad de tu organización.</p><Link to="/participants" className="mt-3 inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">Ir a Participantes para emitir carnets <span aria-hidden="true">→</span></Link></div><button disabled={busy} onClick={() => { setPresetPickerMode('create'); setPresetPickerOpen(true); }} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-brand-primary px-4 font-semibold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-50"><Plus size={16} aria-hidden="true" />Crear plantilla</button></header>
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm">{error}</div>}{notice && <div role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm">{notice}</div>}
      {presetPickerOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setPresetPickerOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="card-preset-title" className="max-h-[min(92dvh,850px)] w-full max-w-5xl overflow-y-auto rounded-2xl border border-border bg-background p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">Diseños premium</p><h2 id="card-preset-title" className="mt-1 text-2xl font-bold">{presetPickerMode === 'apply' ? 'Elegí un diseño para este borrador' : 'Elegí una base para tu carnet'}</h2><p className="mt-2 max-w-2xl text-sm text-text-secondary">{presetPickerMode === 'apply' ? 'Al aplicar una base, reemplazás la composición actual del borrador. La versión publicada solo cambia cuando publicás una nueva.' : 'Cada diseño incluye frente y reverso: el QR va solo adelante; atrás quedan la información útil y la marca Identifikte sutil.'}</p></div><button type="button" onClick={() => setPresetPickerOpen(false)} aria-label="Cerrar selección de diseño" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-xl text-text-secondary hover:text-text-primary">×</button></div><div className="mt-6 grid gap-5 md:grid-cols-2">{templatePresets.map((preset) => <article key={preset.key} className="overflow-hidden rounded-2xl border border-border bg-surface"><div className="flex min-h-64 items-center justify-center gap-3 bg-[#0c1412] p-4"><div className="min-w-0 flex-1"><div className="drop-shadow-[0_14px_24px_rgba(0,0,0,.38)]"><CardLayoutRenderer layout={preset.layout} sideName="front" data={{ organization: { name: 'Tu organización', logo: null, branding: { card_settings: { contact_email: 'contacto@organizacion.org', contact_phone: '+54 9 11 3456-7890' } } }, participant: { fullName: 'Alexandra Rivera', document_number: '36.452.789', emergency_contact_name: 'Ana González', emergency_contact_phone: '+54 9 11 5678-1234' }, card: { cardNumber: '00482' }, credential: { qr: 'IDENTIFIKTE-PREVIEW-ONLY' } }} /></div><p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-wider text-white/70">Frente · QR</p></div><div className="min-w-0 flex-1"><div className="drop-shadow-[0_14px_24px_rgba(0,0,0,.38)]"><CardLayoutRenderer layout={preset.layout} sideName="back" data={{ organization: { name: 'Tu organización', logo: null } }} /></div><p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-wider text-white/70">Reverso · información</p></div></div><div className="p-5"><div className="flex items-center justify-between gap-3"><h3 className="text-lg font-bold">{preset.title}</h3><span className="flex gap-1.5" aria-label={`Paleta de ${preset.title}`}>{preset.colors.map((color) => <i key={color} className="h-4 w-4 rounded-full border border-white/20" style={{ backgroundColor: color }} />)}</span></div><p className="mt-2 min-h-10 text-sm leading-5 text-text-secondary">{preset.description}</p><button type="button" disabled={busy} onClick={() => createTemplate(preset.key)} className="mt-4 min-h-11 w-full rounded-lg bg-brand-primary px-4 font-semibold text-on-brand disabled:opacity-50">{busy ? 'Creando…' : presetPickerMode === 'apply' ? `Aplicar ${preset.title}` : `Usar diseño ${preset.key === 'light' ? 'claro' : 'oscuro'}`}</button></div></article>)}</div></section></div>}
      {!template ? <section><h2 className="mb-4 text-lg font-bold tracking-[-0.015em] text-text-primary">Plantillas de la organización</h2>{templates.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{templates.map((item) => {
        const hasHistory = Boolean(item.active_version_number || item.status === 'ACTIVE');
        return <article key={item.id} className="flex min-w-0 items-stretch rounded-2xl border border-border-subtle bg-surface transition-colors hover:border-border"><button type="button" aria-label={`Abrir plantilla ${item.name}`} onClick={() => openTemplate(item.id)} className="min-w-0 flex-1 rounded-l-2xl p-5 text-left"><strong className="block truncate text-[15px] font-semibold text-text-primary">{item.name}</strong><div className="mt-1.5 text-sm text-text-secondary">{item.width_mm ? `${item.width_mm} × ${item.height_mm} mm · ${item.orientation}` : 'Borrador sin publicar'}</div><div className="mt-0.5 text-xs text-text-muted">{templateStatusLabel(item.status)} · {item.active_version_number ? `Versión ${item.active_version_number}` : 'Sin publicar'}</div></button><div className="flex shrink-0 items-center px-2">{item.status === 'ACTIVE' ? <button type="button" disabled={busy} onClick={() => archiveTemplate(item)} aria-label={`Archivar ${item.name}`} title="Archivar y conservar historial" className="grid h-10 w-10 place-items-center rounded-lg text-text-secondary transition hover:bg-white/5 hover:text-warning disabled:opacity-50"><Layers3 size={17} /></button> : !hasHistory ? <button type="button" disabled={busy} onClick={() => removeTemplate(item)} aria-label={`Eliminar ${item.name}`} title="Eliminar plantilla" className="grid h-10 w-10 place-items-center rounded-lg text-text-secondary transition hover:bg-red-500/10 hover:text-danger disabled:opacity-50"><Trash2 size={17} /></button> : <span className="px-2 text-[11px] text-text-muted">Historial</span>}</div></article>;
      })}</div> : <p className="text-sm text-text-secondary">Todavía no hay plantillas. Creá una con alguno de los dos diseños premium y personalizala a tu gusto.</p>}</section> : <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"><div className="flex min-w-0 flex-1 flex-wrap items-center gap-2"><button onClick={() => setTemplate(null)} className="min-h-10 rounded border border-border px-3 py-2 text-sm">Volver a plantillas</button><input value={name} onChange={(e) => setName(e.target.value.slice(0, 120))} aria-label="Nombre de plantilla" className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2 sm:flex-none" /><span className="max-w-full break-words text-xs text-text-secondary">{templateStatusLabel(template.status)}{template.active_version_number ? ` · versión publicada ${template.active_version_number}` : ' · sin publicar'}</span></div><div className="flex flex-wrap items-center gap-2"><button disabled={busy || template.status === 'ARCHIVED'} onClick={() => { setPresetPickerMode('apply'); setPresetPickerOpen(true); }} className="min-h-10 rounded border border-border px-3 py-2 text-sm">Cambiar diseño base</button><button title="Deshacer" aria-label="Deshacer" disabled={!past.length} onClick={undo} className="min-h-10 min-w-10 rounded border border-border p-2 disabled:opacity-40"><Undo2 size={16} /></button><button title="Rehacer" aria-label="Rehacer" disabled={!future.length} onClick={redo} className="min-h-10 min-w-10 rounded border border-border p-2 disabled:opacity-40"><Redo2 size={16} /></button><button disabled={busy || template.status === 'ARCHIVED'} onClick={save} className="min-h-10 rounded border border-border px-3 py-2 text-sm"><Save size={15} className="mr-1 inline" />Guardar borrador</button><button disabled={busy || template.status === 'ARCHIVED'} onClick={publish} className="min-h-10 rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-on-brand"><Send size={15} className="mr-1 inline" />Publicar versión</button><button disabled={busy || template.status === 'ARCHIVED'} onClick={archive} className="min-h-10 rounded border border-red-500/40 px-3 py-2 text-sm text-red-600">Archivar</button></div></div>
        <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)_300px]">
          <aside className="space-y-5 rounded-xl border border-border bg-surface p-4">
            <section>
              <button type="button" onClick={applyReferenceDesign} className="mb-3 min-h-10 w-full rounded-lg border border-brand-primary px-3 text-sm font-semibold">Aplicar diseño de referencia</button>{roleElement && <label className="mb-4 block text-sm font-semibold">Texto de la etiqueta del rol<input maxLength={40} value={roleElement.data.role_label ?? branding?.card_settings?.default_role ?? 'PARTICIPANTE'} onChange={event => applyLayout({ ...layout, front: { ...layout.front, elements: layout.front.elements.map(item => item.id === roleElement.id ? { ...item, data: { ...item.data, role_label: event.target.value } } : item) } })} className="mt-2 w-full rounded border border-border bg-background p-2" /></label>}<CardSettingsForm onSaved={(settings) => setBranding(current => ({ ...current, card_settings: settings }))} /><h2 className="mt-4 font-semibold">Agregar al carnet</h2>
              <p className="mt-1 text-xs text-text-secondary">Componé el carnet con datos reales, identidad de marca y controles de impresión.</p>
              <div className="mt-3 grid gap-2">
                {Object.entries(elementLabels).map(([type, label]) => <button key={type} type="button" onClick={() => add(type)} disabled={template.status === 'ARCHIVED'} className="min-h-10 rounded-lg border border-border px-3 text-left text-sm hover:border-brand-primary disabled:opacity-50">+ {label}</button>)}
              </div>
            </section>
            <section className="border-t border-border pt-4">
              <h2 className="font-semibold">Fondo del {sideName === 'front' ? 'frente' : 'reverso'}</h2>
              <p className="mt-1 text-xs text-text-secondary">Elegí un tono de la paleta o seleccioná cualquier color.</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {backgroundPresets.map((preset) => <button key={preset.color} type="button" title={preset.label} aria-label={`Usar fondo ${preset.label}`} aria-pressed={layout[sideName].background.color.toLowerCase() === preset.color} onClick={() => setBackgroundColor(preset.color)} className={`flex min-h-12 items-end rounded-lg border p-1 text-[10px] font-medium ${layout[sideName].background.color.toLowerCase() === preset.color.toLowerCase() ? 'border-brand-primary ring-2 ring-brand-primary/40' : 'border-border'}`} style={{ backgroundColor: preset.color, color: ['#102a43', '#123b35', '#482333', '#273449'].includes(preset.color) ? '#ffffff' : '#17202a' }}>{preset.label}</button>)}
              </div>
              <label className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">Elegir otro color<input type="color" aria-label="Elegir color de fondo personalizado" value={layout[sideName].background.color} onChange={(e) => setBackgroundColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent" /></label>
            </section>
            <button type="button" onClick={() => { const back = sideName === 'front' ? 'back' : 'front'; if (back === 'back' && !layout.back) addDesignedBack(); setSideName(back); setSelectedId(null); }} className="min-h-10 w-full rounded-lg border border-border px-3 text-sm font-semibold">{sideName === 'front' ? (layout.back ? 'Ver reverso' : 'Diseñar el reverso') : 'Volver al frente'}</button>
            {sideName === 'back' && <button type="button" onClick={async () => { if (await confirm({ title: 'Quitar reverso', description: '¿Quitar el reverso de esta plantilla?', confirmLabel: 'Quitar reverso', confirmVariant: 'destructive' })) { applyLayout({ ...layout, back: null }); setSideName('front'); } }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-danger">Quitar reverso</button>}
            {sideName === 'back' && !layout.back.elements.length && <button type="button" onClick={addDesignedBack} className="min-h-10 w-full rounded-lg bg-brand-primary px-3 text-sm font-semibold text-on-brand">Agregar diseño al reverso</button>}
            <label className="block text-sm font-semibold">Orientación del carnet<select value={layout.orientation} onChange={(e) => { const short = Math.min(layout.width_mm, layout.height_mm); const long = Math.max(layout.width_mm, layout.height_mm); setCanvasSize(e.target.value === 'PORTRAIT' ? short : long, e.target.value === 'PORTRAIT' ? long : short); }} className="mt-2 w-full rounded-lg border border-border bg-background p-2"><option value="LANDSCAPE">Horizontal</option><option value="PORTRAIT">Vertical</option></select></label>
            <details className="border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-semibold">Tamaño y guías de impresión</summary>
              <div className="mt-3 space-y-3">
                <label className="block text-sm">Formato<select value={`${layout.width_mm}x${layout.height_mm}`} onChange={(e) => e.target.value === '85.6x53.98' ? setCanvasSize(85.6, 53.98) : e.target.value === '53.98x85.6' ? setCanvasSize(53.98, 85.6) : null} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value={`${layout.width_mm}x${layout.height_mm}`}>Tamaño actual</option><option value="85.6x53.98">Estándar horizontal · 85,6 × 53,98 mm</option><option value="53.98x85.6">Estándar vertical · 53,98 × 85,6 mm</option></select></label>
                <div className="grid grid-cols-2 gap-2"><label className="text-xs">Ancho (mm)<input type="number" min="30" max="300" step="0.1" value={layout.width_mm} onChange={(e) => setCanvasSize(Number(e.target.value), layout.height_mm, Number(e.target.value) > layout.height_mm ? 'LANDSCAPE' : 'PORTRAIT')} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label><label className="text-xs">Alto (mm)<input type="number" min="30" max="300" step="0.1" value={layout.height_mm} onChange={(e) => setCanvasSize(layout.width_mm, Number(e.target.value), layout.width_mm > Number(e.target.value) ? 'LANDSCAPE' : 'PORTRAIT')} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label></div>
                <label className="block text-xs">Sangrado para impresión (mm)<input type="number" min="0" max="10" step="0.1" value={layout.bleed_mm} onChange={(e) => updateCurrent((next) => { next.bleed_mm = Number(e.target.value); })} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
                <label className="block text-xs">Margen de seguridad (mm)<input type="number" min="0" max="30" step="0.1" value={layout.safe_margin_mm} onChange={(e) => updateCurrent((next) => { next.safe_margin_mm = Number(e.target.value); })} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />Ajustar elementos a la cuadrícula</label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />Mostrar guías de impresión</label>
                <label className="flex items-center gap-2 text-xs">Acercamiento<input type="range" min="3" max="10" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
              </div>
            </details>
          </aside>
          <section className="min-w-0 rounded-xl border border-border bg-surface p-4"><div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Vista previa · {sideName === 'front' ? 'Frente' : 'Reverso'}</h2><p className="mt-1 text-xs text-text-secondary">Arrastrá para mover. Usá el tirador azul para achicar o agrandar.</p></div><span className="rounded-full border border-border px-2.5 py-1 text-xs text-text-secondary">{layout.width_mm} × {layout.height_mm} mm</span></div><div className="overflow-auto rounded-lg border border-border bg-[#e6ecea] p-5 sm:p-8"><div ref={stage} onPointerMove={moveGesture} onPointerUp={endGesture} onPointerCancel={endGesture} className="relative mx-auto shadow-[0_18px_45px_rgba(5,24,20,.24)]" style={{ width: `${(layout.width_mm + 2 * layout.bleed_mm) * zoom}px`, maxWidth: '100%', aspectRatio: `${layout.width_mm + 2 * layout.bleed_mm}/${layout.height_mm + 2 * layout.bleed_mm}` }}><CardLayoutRenderer layout={layout} sideName={sideName} data={{ ...sampleData, organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null, branding: previewBranding } }} editor guides={guides} selectedId={selectedId} onSelect={setSelectedId} onPointerDown={(event, element) => startGesture(event, element, 'move')} onResizeStart={(event, element) => startGesture(event, element, 'resize')} className="h-full w-full" /></div></div><p className="mt-3 flex items-start gap-2 text-xs text-text-secondary"><Eye size={14} className="mt-0.5 shrink-0 text-brand-primary" />Vista con datos de ejemplo. Si falta el mail o teléfono institucional, se muestran ejemplos: completalos en Datos institucionales del carnet. El PDF usa los datos reales.</p></section>
          <aside className="space-y-4 rounded-xl border border-border bg-surface p-4"><div className="flex items-center gap-2"><Layers3 size={17} className="text-brand-primary" /><h2 className="font-semibold">Elementos y ajustes</h2></div><div className="max-h-48 space-y-1 overflow-auto">{layout[sideName].elements.slice().sort((a, b) => b.z_index - a.z_index).map((item) => <button key={item.id} onClick={() => setSelectedId(item.id)} className={`block w-full rounded-lg px-2.5 py-2 text-left text-xs ${item.id === selectedId ? 'bg-brand-primary/15 text-text-primary' : 'text-text-secondary hover:bg-background'}`}>{elementLabels[item.type]} · {item.data.content || (item.data.field === 'participant.full_name' ? 'Nombre' : cardData.cardFieldLabels[item.data.field] || (item.data.source === 'organization.logo' ? 'Logo circular' : item.data.shape))}</button>)}</div>{selected ? <div className="space-y-2.5 border-t border-border pt-3"><div className="flex gap-2">{[[ArrowUp, 'Subir capa', () => reorder(1)], [ArrowDown, 'Bajar capa', () => reorder(-1)], [selected.visible ? EyeOff : Eye, selected.visible ? 'Ocultar capa' : 'Mostrar capa', () => mutateSelected((item) => ({ ...item, visible: !item.visible }))], [Copy, 'Duplicar', duplicateSelected], [Trash2, 'Eliminar', removeSelected]].map(([Icon, label, action]) => <button key={label} type="button" onClick={action} title={label} aria-label={label} className="grid h-9 w-9 place-items-center rounded-lg border border-border text-text-secondary hover:border-brand-primary/50 hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><Icon size={14} /></button>)}</div><div className="grid grid-cols-2 gap-2">{[['x_mm', 'Horizontal (mm)'], ['y_mm', 'Vertical (mm)'], ['width_mm', selected.type === 'IMAGE' ? 'Diámetro (mm)' : 'Ancho (mm)'], ['height_mm', 'Alto (mm)']].filter(([key]) => !(selected.type === 'IMAGE' && key === 'height_mm')).map(([key, label]) => <label key={key} className="text-[11px] text-text-secondary">{label}<input type="number" min="0" step="0.1" value={selected[key]} onChange={(e) => changeDimension(key, Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-text-primary" /></label>)}</div>{selected.type !== 'QR' && <label className="block text-xs text-text-secondary">Rotación °<input type="number" min="-180" max="180" step="15" value={selected.rotation_deg} onChange={(e) => mutateSelected((item) => ({ ...item, rotation_deg: Number(e.target.value) }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-text-primary" /></label>}{selected.type === 'IMAGE' && <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3"><div><p className="text-xs font-semibold text-text-primary">Logo circular</p><p className="mt-1 text-[11px] leading-4 text-text-secondary">Se toma de la identidad de tu organización y siempre se muestra recortado con un marco.</p></div><label className="block text-xs text-text-secondary">Ajuste de imagen<select value={selected.style.fit || 'cover'} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, fit: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-text-primary"><option value="cover">Rellenar el círculo</option><option value="contain">Mostrar logo completo</option></select></label><label className="flex items-center justify-between gap-3 text-xs text-text-secondary">Color del marco<input type="color" aria-label="Color del marco del logo" value={selected.style.frame_color || '#00a86b'} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, frame_color: e.target.value } }))} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent" /></label><label className="flex items-center justify-between gap-3 text-xs text-text-secondary">Fondo del medallón<input type="color" aria-label="Color de fondo del medallón" value={selected.style.frame_background_color || '#ffffff'} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, frame_background_color: e.target.value } }))} className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent" /></label><label className="block text-xs text-text-secondary">Grosor del marco · {Number(selected.style.frame_width_mm ?? 0.8).toFixed(1)} mm<input type="range" min="0" max="3" step="0.1" value={selected.style.frame_width_mm ?? 0.8} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, frame_width_mm: Number(e.target.value) } }))} className="mt-2 w-full accent-brand-primary" /></label></div>}{['TEXT', 'DYNAMIC_TEXT'].includes(selected.type) && <>{selected.type === 'TEXT' ? <label className="block text-xs">Texto<input value={selected.data.content} onChange={(e) => mutateSelected((item) => ({ ...item, data: { content: e.target.value.slice(0, 200) } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label> : <label className="block text-xs">Campo<select value={selected.data.field} onChange={(e) => mutateSelected((item) => ({ ...item, data: { field: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2">{Object.entries(cardData.cardFieldLabels).map(([field, label]) => <option key={field} value={field}>{label}</option>)}</select></label>}<label className="block text-xs">Fuente<select value={selected.style.font_family} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_family: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value="INTER">Manrope</option><option value="ARIAL">Manrope compatibilidad</option><option value="SANS">Sans</option><option value="SERIF">Serif elegante</option></select></label><label className="block text-xs">Tamaño de fuente mm<input type="number" min="1" max="20" step="0.2" value={selected.style.font_size_mm} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_size_mm: Number(e.target.value) } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label><label className="block text-xs">Peso<select value={selected.style.font_weight} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_weight: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select></label><label className="block text-xs">Alineación<select value={selected.style.align} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, align: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value="start">Izquierda</option><option value="middle">Centro</option><option value="end">Derecha</option></select></label><label className="block text-xs">Color<input type="color" value={selected.style.color} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, color: e.target.value } }))} className="mt-1 h-8 w-full" /></label><label className="block text-xs">Espaciado · {Number(selected.style.letter_spacing_mm || 0).toFixed(2)} mm<input type="range" min="0" max="1" step="0.02" value={selected.style.letter_spacing_mm || 0} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, letter_spacing_mm: Number(e.target.value) } }))} className="mt-2 w-full accent-brand-primary" /></label></>}{selected.type === 'SHAPE' && <>{selected.data.shape === 'USEFUL_PHONE_TABLE' && <><label className="block text-xs">Tamaño del texto de teléfonos útiles<input type="number" min="1" max="8" step="0.1" value={selected.style.font_size_mm || 2.5} onChange={event => mutateSelected(item => ({ ...item, style: { ...item.style, font_size_mm: Math.max(1, Math.min(8, Number(event.target.value))) } }))} className="mt-1 w-full rounded border border-border bg-background p-2" /></label><label className="block text-xs">Color de texto e íconos<input type="color" value={selected.style.text_color || '#123e34'} onChange={event => mutateSelected(item => ({ ...item, style: { ...item.style, text_color: event.target.value } }))} className="mt-1 h-8 w-full" /></label></>}<label className="block text-xs">Forma<select value={selected.data.shape} onChange={(e) => mutateSelected((item) => ({ ...item, data: { shape: e.target.value } }))} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value="RECTANGLE">Rectángulo</option><option value="LINE">Línea</option><option value="CIRCLE">Círculo</option><option value="WAVE">Onda</option><option value="RINGS">Aros concéntricos</option><option value="IDENTIFIKTE_MARK">Isotipo identifikte</option><option value="DIAGONAL_PANEL">Panel diagonal</option><option value="DIAGONAL_LINE">Línea diagonal</option><option value="DOT_GRID">Puntillado</option><option value="CONTOUR_LINES">Filigrana de contorno</option><option value="CONCENTRIC_ARCS">Arcos grabados</option>{cardArtwork.artworkShapes.map(shape => <option key={shape} value={shape}>{({ ICON_PHONE: 'Ícono de teléfono', ICON_MAIL: 'Ícono de correo', ICON_POLICE: 'Ícono de policía', ICON_MEDICAL: 'Ícono médico', ICON_FIRE: 'Ícono de bomberos', VERTICAL_LINE: 'Separador vertical', TOP_SWEEP: 'Curva superior', FOOTER_SWEEP: 'Onda inferior', USEFUL_PHONE_TABLE: 'Tabla de teléfonos útiles' })[shape]}</option>)}</select></label><label className="block text-xs">Relleno<input type="color" value={selected.style.fill || '#ffffff'} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, fill: e.target.value } }))} className="mt-1 h-8 w-full" /></label><label className="block text-xs">Borde<input type="color" value={selected.style.stroke || '#17202a'} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, stroke: e.target.value } }))} className="mt-1 h-8 w-full" /></label><label className="block text-xs">Grosor del borde · {Number(selected.style.stroke_width_mm || 0).toFixed(1)} mm<input type="range" min="0" max="5" step="0.1" value={selected.style.stroke_width_mm || 0} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, stroke_width_mm: Number(e.target.value) } }))} className="mt-2 w-full accent-brand-primary" /></label>{selected.data.shape === 'RECTANGLE' && <label className="block text-xs">Esquinas redondeadas · {Number(selected.style.corner_radius_mm || 0).toFixed(1)} mm<input type="range" min="0" max="20" step="0.5" value={selected.style.corner_radius_mm || 0} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, corner_radius_mm: Number(e.target.value) } }))} className="mt-2 w-full accent-brand-primary" /></label>}</>}</div> : <p className="text-xs text-text-secondary">Seleccioná una capa para editar sus propiedades.</p>}<div className="border-t border-border pt-3"><h3 className="mb-1 text-sm font-semibold">Versiones publicadas</h3>{template.versions?.length ? template.versions.map((version) => <div key={version.id} className="text-xs text-text-secondary">v{version.version_number} · {new Date(version.created_at).toLocaleDateString()}</div>) : <p className="text-xs text-text-secondary">Sin versiones todavía.</p>}</div></aside></div>
      </>}</div>
    </main>
  </div>;
}
