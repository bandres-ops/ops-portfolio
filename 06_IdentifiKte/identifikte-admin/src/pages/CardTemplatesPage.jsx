import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, Eye, Layers3, Plus, Save, Send, Trash2, Undo2, Redo2 } from 'lucide-react';
import api from '../services/api';
import CardLayoutRenderer from '../features/cards/CardLayoutRenderer';
import { basicCardLayout, cardElementSchema, cardLayoutSchema, newElement } from '../features/cards/cardLayout';
import { useAuth } from '../context/AuthContext';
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
  return error?.response?.data?.message || error?.message || 'No pudimos completar la acción.';
};
const sampleData = { organization: { name: 'Organización de ejemplo', logo: null }, participant: { fullName: 'Nombre de participante' }, card: { cardNumber: '000123' }, credential: { qr: null } };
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
const nextTemplateName = (templates) => {
  const existingNames = new Set(templates.map((item) => item.name));
  let number = 1;
  while (existingNames.has(`Carnet ${number}`)) number += 1;
  return `Carnet ${number}`;
};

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
  const [branding, setBranding] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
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
  const createTemplate = async () => {
    setBusy(true); setError('');
    try {
      const response = await api.post('/api/organization/card-templates', { name: nextTemplateName(templates), layout: basicCardLayout() });
      await loadTemplates(); await openTemplate(response.data.data.id);
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const save = async () => {
    const valid = cardLayoutSchema.safeParse(layout);
    if (!valid.success) { setError(valid.error.issues[0]?.message || 'El diseño no es válido.'); return; }
    setBusy(true); setError('');
    try {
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
  const add = (type) => {
    const element = newElement(type, 8, 8);
    element.width_mm = Math.min(element.width_mm, layout.width_mm);
    element.height_mm = Math.min(element.height_mm, layout.height_mm);
    element.x_mm = Math.max(0, Math.min(element.x_mm, layout.width_mm - element.width_mm));
    element.y_mm = Math.max(0, Math.min(element.y_mm, layout.height_mm - element.height_mm));
    if (element.type === 'QR') { element.width_mm = 25; element.height_mm = 25; element.x_mm = Math.max(0, Math.min(56, layout.width_mm - 25)); element.y_mm = Math.max(0, Math.min(15, layout.height_mm - 25)); }
    const parsed = cardElementSchema.safeParse(element);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || 'Elemento inválido.'); return; }
    applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: [...layout[sideName].elements, parsed.data] } }); setSelectedId(element.id);
  };
  const mutateSelected = (mutator) => applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: layout[sideName].elements.map((element) => element.id === selectedId ? mutator(element) : element) } });
  const removeSelected = () => { if (selected) { applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: layout[sideName].elements.filter((element) => element.id !== selectedId) } }); setSelectedId(null); } };
  const duplicateSelected = () => { if (selected) { const copy = { ...structuredClone(selected), id: crypto.randomUUID(), x_mm: Math.min(layout.width_mm - selected.width_mm, selected.x_mm + 3), y_mm: Math.min(layout.height_mm - selected.height_mm, selected.y_mm + 3), z_index: Math.max(...layout[sideName].elements.map((item) => item.z_index), 0) + 1 }; applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: [...layout[sideName].elements, copy] } }); setSelectedId(copy.id); } };
  const reorder = (direction) => { if (!selected) return; const elements = [...layout[sideName].elements].sort((a, b) => a.z_index - b.z_index); const index = elements.findIndex((item) => item.id === selectedId); const target = Math.max(0, Math.min(elements.length - 1, index + direction)); [elements[index], elements[target]] = [elements[target], elements[index]]; applyLayout({ ...layout, [sideName]: { ...layout[sideName], elements: elements.map((item, i) => ({ ...item, z_index: (i + 1) * 10 })) } }); };
  const undo = () => { if (!past.length) return; const previous = past.at(-1); setFuture((items) => [layout, ...items]); setPast((items) => items.slice(0, -1)); setLayout(previous); };
  const redo = () => { if (!future.length) return; setPast((items) => [...items, layout]); setLayout(future[0]); setFuture((items) => items.slice(1)); };
  const point = (event) => { const rect = stage.current.getBoundingClientRect(); return { x: (event.clientX - rect.left) * ((layout.width_mm + 2 * layout.bleed_mm) / rect.width) - layout.bleed_mm, y: (event.clientY - rect.top) * ((layout.height_mm + 2 * layout.bleed_mm) / rect.height) - layout.bleed_mm }; };
  const startGesture = (event, element, mode) => {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event); gesture.current = { id: element.id, mode, start: p, before: structuredClone(layout), item: structuredClone(element) };
  };
  const moveGesture = (event) => {
    const current = gesture.current; if (!current) return;
    const p = point(event); const dx = p.x - current.start.x; const dy = p.y - current.start.y;
    updateCurrent((next) => { next[sideName].elements = next[sideName].elements.map((element) => {
      if (element.id !== current.id) return element;
      const grid = (value) => snap ? Math.round(value * 2) / 2 : value;
      if (current.mode === 'move') return { ...element, x_mm: Math.max(0, Math.min(layout.width_mm - element.width_mm, grid(current.item.x_mm + dx))), y_mm: Math.max(0, Math.min(layout.height_mm - element.height_mm, grid(current.item.y_mm + dy))) };
      let width = Math.max(1, current.item.width_mm + dx); let height = Math.max(1, current.item.height_mm + dy);
      if (element.type === 'QR') width = height = Math.max(25, Math.min(width, height));
      if (element.type === 'IMAGE') { const ratio = current.item.width_mm / current.item.height_mm; height = width / ratio; }
      width = Math.min(width, layout.width_mm - current.item.x_mm); height = Math.min(height, layout.height_mm - current.item.y_mm);
      if (element.type === 'QR') width = height = Math.max(25, Math.min(width, height));
      return { ...element, width_mm: grid(width), height_mm: grid(height) };
    }); });
  };
  const endGesture = () => { if (gesture.current) { setPast((items) => [...items.slice(-49), gesture.current.before]); setFuture([]); gesture.current = null; } };
  const setCanvasSize = (width, height, orientation) => {
    const next = structuredClone(layout); next.width_mm = width; next.height_mm = height; next.orientation = orientation;
    for (const side of [next.front, next.back].filter(Boolean)) side.elements = side.elements.map((element) => {
      let w = Math.min(element.width_mm, width); let h = Math.min(element.height_mm, height);
      if (element.type === 'QR') w = h = Math.max(25, Math.min(w, h, width, height));
      if (element.type === 'IMAGE') { w = Math.min(element.width_mm, width, (height * element.width_mm) / element.height_mm); h = w / (element.width_mm / element.height_mm); }
      return { ...element, width_mm: w, height_mm: h, x_mm: Math.max(0, Math.min(element.x_mm, width - w)), y_mm: Math.max(0, Math.min(element.y_mm, height - h)) };
    });
    applyLayout(next);
  };

  return <div className="flex h-screen overflow-hidden bg-background text-text-primary">
    <Sidebar className="z-10" />
    <main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
    <div className="mx-auto max-w-[1500px]">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-brand-primary">Identidad · Carnets</p><h1 className="text-2xl font-bold">Diseño de carnets</h1><p className="max-w-2xl text-sm text-text-secondary">Diseñá el carnet que después podrás emitir para los participantes de tu organización.</p><Link to="/participants" className="mt-2 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-brand-primary hover:underline">Ir a Participantes para emitir carnets <span aria-hidden="true">→</span></Link></div><button disabled={busy} onClick={createTemplate} className="min-h-11 rounded-lg bg-brand-primary px-4 py-2 font-semibold text-slate-950"><Plus size={16} className="mr-1 inline" />Crear plantilla</button></header>
      {error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm">{error}</div>}{notice && <div role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm">{notice}</div>}
      {!template ? <section className="rounded-2xl border border-border bg-surface p-5"><h2 className="mb-3 font-semibold">Plantillas de la organización</h2>{templates.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{templates.map((item) => <button key={item.id} onClick={() => openTemplate(item.id)} className="rounded-xl border border-border p-4 text-left hover:border-brand-primary"><strong>{item.name}</strong><div className="mt-1 text-sm text-text-secondary">{item.width_mm ? `${item.width_mm} × ${item.height_mm} mm · ${item.orientation}` : 'Borrador sin publicar'}</div><div className="text-xs text-text-secondary">{templateStatusLabel(item.status)} · {item.active_version_number ? `Versión ${item.active_version_number}` : 'Sin publicar'}</div></button>)}</div> : <p className="text-sm text-text-secondary">Todavía no hay plantillas. Podés crear una plantilla básica como borrador.</p>}</section> : <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"><div className="flex min-w-0 flex-1 flex-wrap items-center gap-2"><button onClick={() => setTemplate(null)} className="min-h-10 rounded border border-border px-3 py-2 text-sm">Volver a plantillas</button><input value={name} onChange={(e) => setName(e.target.value.slice(0, 120))} aria-label="Nombre de plantilla" className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2 sm:flex-none" /><span className="max-w-full break-words text-xs text-text-secondary">{templateStatusLabel(template.status)}{template.active_version_number ? ` · versión publicada ${template.active_version_number}` : ' · sin publicar'}</span></div><div className="flex flex-wrap items-center gap-2"><button title="Deshacer" aria-label="Deshacer" disabled={!past.length} onClick={undo} className="min-h-10 min-w-10 rounded border border-border p-2 disabled:opacity-40"><Undo2 size={16} /></button><button title="Rehacer" aria-label="Rehacer" disabled={!future.length} onClick={redo} className="min-h-10 min-w-10 rounded border border-border p-2 disabled:opacity-40"><Redo2 size={16} /></button><button disabled={busy || template.status === 'ARCHIVED'} onClick={save} className="min-h-10 rounded border border-border px-3 py-2 text-sm"><Save size={15} className="mr-1 inline" />Guardar borrador</button><button disabled={busy || template.status === 'ARCHIVED'} onClick={publish} className="min-h-10 rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-slate-950"><Send size={15} className="mr-1 inline" />Publicar versión</button><button disabled={busy || template.status === 'ARCHIVED'} onClick={archive} className="min-h-10 rounded border border-red-500/40 px-3 py-2 text-sm text-red-600">Archivar</button></div></div>
        <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)_300px]">
          <aside className="space-y-5 rounded-xl border border-border bg-surface p-4">
            <section>
              <h2 className="font-semibold">Agregar al carnet</h2>
              <p className="mt-1 text-xs text-text-secondary">Elegí qué querés sumar. Después podés moverlo y cambiar su tamaño.</p>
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
            <button type="button" onClick={() => { const back = sideName === 'front' ? 'back' : 'front'; if (back === 'back' && !layout.back) updateCurrent((next) => { next.back = { background: { color: '#ffffff' }, elements: [] }; }); setSideName(back); setSelectedId(null); }} className="min-h-10 w-full rounded-lg border border-border px-3 text-sm font-semibold">{sideName === 'front' ? 'Diseñar el reverso' : 'Volver al frente'}</button>
            {sideName === 'back' && <button type="button" onClick={() => { if (window.confirm('¿Quitar el reverso de esta plantilla?')) { applyLayout({ ...layout, back: null }); setSideName('front'); } }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-danger">Quitar reverso</button>}
            <details className="border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-semibold">Tamaño y guías de impresión</summary>
              <div className="mt-3 space-y-3">
                <label className="block text-sm">Formato<select value={`${layout.width_mm}x${layout.height_mm}`} onChange={(e) => e.target.value === '85.6x53.98' ? setCanvasSize(85.6, 53.98, 'LANDSCAPE') : null} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value={`${layout.width_mm}x${layout.height_mm}`}>Tamaño actual</option><option value="85.6x53.98">Carnet estándar · 85,6 × 53,98 mm</option></select></label>
                <div className="grid grid-cols-2 gap-2"><label className="text-xs">Ancho (mm)<input type="number" min="30" max="300" step="0.1" value={layout.width_mm} onChange={(e) => setCanvasSize(Number(e.target.value), layout.height_mm, Number(e.target.value) > layout.height_mm ? 'LANDSCAPE' : 'PORTRAIT')} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label><label className="text-xs">Alto (mm)<input type="number" min="30" max="300" step="0.1" value={layout.height_mm} onChange={(e) => setCanvasSize(layout.width_mm, Number(e.target.value), layout.width_mm > Number(e.target.value) ? 'LANDSCAPE' : 'PORTRAIT')} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label></div>
                <label className="block text-xs">Sangrado para impresión (mm)<input type="number" min="0" max="10" step="0.1" value={layout.bleed_mm} onChange={(e) => updateCurrent((next) => { next.bleed_mm = Number(e.target.value); })} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
                <label className="block text-xs">Margen de seguridad (mm)<input type="number" min="0" max="30" step="0.1" value={layout.safe_margin_mm} onChange={(e) => updateCurrent((next) => { next.safe_margin_mm = Number(e.target.value); })} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />Ajustar elementos a la cuadrícula</label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />Mostrar guías de impresión</label>
                <label className="flex items-center gap-2 text-xs">Acercamiento<input type="range" min="3" max="10" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
              </div>
            </details>
          </aside>
          <section className="min-w-0 rounded-xl border border-border bg-surface p-4"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Vista previa · {sideName === 'front' ? 'Frente' : 'Reverso'}</h2><span className="text-xs text-text-secondary">{layout.width_mm} × {layout.height_mm} mm · {layout.orientation}</span></div><div className="overflow-auto rounded-lg bg-slate-200 p-8"><div ref={stage} onPointerMove={moveGesture} onPointerUp={endGesture} onPointerCancel={endGesture} className="relative mx-auto shadow-lg" style={{ width: `${(layout.width_mm + 2 * layout.bleed_mm) * zoom}px`, maxWidth: '100%', aspectRatio: `${layout.width_mm + 2 * layout.bleed_mm}/${layout.height_mm + 2 * layout.bleed_mm}` }}><CardLayoutRenderer layout={layout} sideName={sideName} data={{ ...sampleData, organization: { name: user?.organizationName || user?.organization?.name || 'Organización', logo: branding?.logo_url || null } }} editor guides={guides} selectedId={selectedId} onSelect={setSelectedId} onPointerDown={(event, element) => startGesture(event, element, 'move')} onResizeStart={(event, element) => startGesture(event, element, 'resize')} className="h-full w-full" /></div></div><p className="mt-3 text-xs text-amber-700"><Eye size={14} className="mr-1 inline" />El QR que ves es solo una muestra. El carnet emitido tendrá el código real del participante.</p></section>
          <aside className="space-y-4 rounded-xl border border-border bg-surface p-4"><div className="flex items-center gap-2"><Layers3 size={17} /><h2 className="font-semibold">Elementos del carnet</h2></div><div className="max-h-48 space-y-1 overflow-auto">{layout[sideName].elements.slice().sort((a, b) => b.z_index - a.z_index).map((item) => <button key={item.id} onClick={() => setSelectedId(item.id)} className={`block w-full rounded px-2 py-1 text-left text-xs ${item.id === selectedId ? 'bg-brand-primary/20' : 'hover:bg-background'}`}>{elementLabels[item.type]} · {item.data.content || (item.data.field === 'participant.full_name' ? 'Nombre' : item.data.field === 'organization.name' ? 'Organización' : item.data.field === 'card.card_number' ? 'Número de carnet' : item.data.source === 'organization.logo' ? 'Logo' : item.data.shape)}</button>)}</div>{selected ? <div className="space-y-2 border-t border-border pt-3"><div className="flex gap-2"><button onClick={() => reorder(1)} title="Subir capa" className="rounded border border-border p-2"><ArrowUp size={14} /></button><button onClick={() => reorder(-1)} title="Bajar capa" className="rounded border border-border p-2"><ArrowDown size={14} /></button><button onClick={duplicateSelected} title="Duplicar" className="rounded border border-border p-2"><Copy size={14} /></button><button onClick={removeSelected} title="Eliminar" className="rounded border border-border p-2 text-red-600"><Trash2 size={14} /></button></div><div className="grid grid-cols-2 gap-2">{[['x_mm', 'Horizontal (mm)'], ['y_mm', 'Vertical (mm)'], ['width_mm', 'Ancho (mm)'], ['height_mm', 'Alto (mm)']].map(([key, label]) => <label key={key} className="text-[11px]">{label}<input type="number" min="0" step="0.1" value={selected[key]} onChange={(e) => mutateSelected((item) => ({ ...item, [key]: Number(e.target.value) }))} className="mt-1 w-full rounded border border-border bg-background p-1.5" /></label>)}</div>{selected.type !== 'QR' && <label className='block text-xs'>Rotación °<input type='number' min='-180' max='180' step='15' value={selected.rotation_deg} onChange={(e) => mutateSelected((item) => ({ ...item, rotation_deg: Number(e.target.value) }))} className='mt-1 w-full rounded border border-border bg-background p-2' /></label>}{['TEXT', 'DYNAMIC_TEXT'].includes(selected.type) && <>{selected.type === 'TEXT' ? <label className="block text-xs">Texto<input value={selected.data.content} onChange={(e) => mutateSelected((item) => ({ ...item, data: { content: e.target.value.slice(0, 200) } }))} className="mt-1 w-full rounded border border-border bg-background p-2" /></label> : <label className="block text-xs">Campo<select value={selected.data.field} onChange={(e) => mutateSelected((item) => ({ ...item, data: { field: e.target.value } }))} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="participant.full_name">Nombre participante</option><option value="organization.name">Organización</option><option value="card.card_number">Número carnet</option></select></label>}<label className="block text-xs">Fuente<select value={selected.style.font_family} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_family: e.target.value } }))} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="INTER">Inter</option><option value="ARIAL">Arial</option><option value="SANS">Sans</option></select></label><label className="block text-xs">Tamaño de fuente mm<input type="number" min="1" max="20" step="0.2" value={selected.style.font_size_mm} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_size_mm: Number(e.target.value) } }))} className="mt-1 w-full rounded border border-border bg-background p-2" /></label><label className="block text-xs">Peso<select value={selected.style.font_weight} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, font_weight: e.target.value } }))} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select></label><label className="block text-xs">Alineación<select value={selected.style.align} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, align: e.target.value } }))} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="start">Izquierda</option><option value="middle">Centro</option><option value="end">Derecha</option></select></label><label className="block text-xs">Color<input type="color" value={selected.style.color} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, color: e.target.value } }))} className="mt-1 h-8 w-full" /></label></>}{selected.type === "SHAPE" && <><label className="block text-xs">Forma<select value={selected.data.shape} onChange={(e) => mutateSelected((item) => ({ ...item, data: { shape: e.target.value } }))} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="RECTANGLE">Rectángulo</option><option value="LINE">Línea</option><option value="CIRCLE">Círculo</option></select></label><label className="block text-xs">Relleno<input type="color" value={selected.style.fill || "#ffffff"} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, fill: e.target.value } }))} className="mt-1 h-8 w-full" /></label><label className="block text-xs">Borde<input type="color" value={selected.style.stroke || "#17202a"} onChange={(e) => mutateSelected((item) => ({ ...item, style: { ...item.style, stroke: e.target.value } }))} className="mt-1 h-8 w-full" /></label></>}</div> : <p className="text-xs text-text-secondary">Seleccioná una capa para editar sus propiedades.</p>}<div className="border-t border-border pt-3"><h3 className="mb-1 text-sm font-semibold">Versiones publicadas</h3>{template.versions?.length ? template.versions.map((version) => <div key={version.id} className="text-xs text-text-secondary">v{version.version_number} · {new Date(version.created_at).toLocaleDateString()}</div>) : <p className="text-xs text-text-secondary">Sin versiones todavía.</p>}</div></aside></div>
      </>}</div>
    </main>
  </div>;
}
