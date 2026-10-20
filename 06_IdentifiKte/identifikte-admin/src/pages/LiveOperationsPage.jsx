import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, Map, MapPin, Plus, Search, ShieldAlert, UserRound, Users, Route as RouteIcon, ArrowUp, ArrowDown, FileText, Upload, Trash2, Truck } from 'lucide-react';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { PageLoader } from '../components/ui/PageLoader';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import OperationalMapPage from './OperationalMapPage';
import { createEventSocket } from '../services/socket';
import { OperationalTimeline } from '../components/operations/OperationalTimeline';
import { AttendanceControlMonitor } from '../components/operations/AttendanceControlMonitor';
import { AlertCenter } from '../components/operations/AlertCenter';
import IncidentLocationPicker from '../components/operations/IncidentLocationPicker';
import { VehicleOfflineAlertSettings } from '../components/operations/VehicleOfflineAlertSettings';
import { MediaPreview } from '../components/ui/MediaPreview';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import { useAuth } from '../context/AuthContext';
import { LiveOperationsLayout } from '../components/operations/LiveOperationsLayout';
import { OperationsStaffView } from '../components/operations/OperationsStaffView';
import { buildLatestLocations, buildViewLocations, DEFAULT_CENTER, LOCATION_STATUS_LABELS } from '../utils/mapUtils';
import { useToast } from '../context/ToastContext';
import { checkpointEnteredToastMessage, subscribeToCheckpointAlerts } from '../utils/checkpointAlerts';
import { buildAttentionItems, notifyIncidentUpdate, subscribeToOperationsRealtime } from '../utils/operationsRealtime';

const INCIDENT_TYPE_LABELS = { MEDICAL: 'Médico', SECURITY: 'Seguridad', LOGISTICS: 'Logística', LOST_PERSON: 'Persona perdida', VEHICLE: 'Vehículo', INFRASTRUCTURE: 'Infraestructura', OTHER: 'Otro' };
const INCIDENT_SEVERITY_LABELS = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', CRITICAL: 'Crítica' };
const INCIDENT_STATUS_LABELS = { OPEN: 'Abierto', IN_PROGRESS: 'En progreso', RESOLVED: 'Resuelto', CANCELLED: 'Cancelado' };
const INCIDENT_STATUS_VARIANTS = { OPEN: 'warning', IN_PROGRESS: 'info', RESOLVED: 'success', CANCELLED: 'default' };

const formatDate = (value) => value
  ? new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Sin fecha';

const formatEventLocation = (location) => {
  if (typeof location === 'string') return location.trim() || 'Sin ubicación configurada';
  if (!location || typeof location !== 'object') return 'Sin ubicación configurada';
  const parts = [location.name, location.address, location.city]
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => part.trim());
  return [...new Set(parts)].join(' · ') || 'Sin ubicación configurada';
};

const formatRelative = (value) => {
  if (!value) return 'Sin fecha';
  const age = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(age / 60000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  return `Hace ${Math.floor(minutes / 60)} h`;
};

function PreviewPanel({ title, icon: Icon, children, action }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border-subtle bg-surface/80 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-bold text-text-primary"><Icon size={17} className="text-brand-primary" />{title}</div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function IncidentPanel({ incidents, summary, filters, onFiltersChange, onCreate, onOpen, loading }) {
  const [selectedId, setSelectedId] = useState(null);
  const selected = incidents.find((incident) => incident.id === selectedId) || incidents[0] || null;
  const setStatus = (status) => onFiltersChange({ status });
  return <section className="min-w-0"><div className="flex flex-col gap-4 pb-4 xl:flex-row xl:items-center xl:justify-between"><div><h2 className="text-3xl font-black tracking-tight text-text-primary">Incidentes</h2><p className="mt-1 text-base text-text-secondary">Situaciones que requieren seguimiento del equipo.</p></div><div className="flex flex-wrap items-center gap-3"><div className="flex rounded-lg border border-border bg-surface p-1"><button type="button" onClick={() => setStatus('')} className={`rounded-md px-4 py-2 text-sm font-semibold ${!filters.status ? 'bg-brand-primary/15 text-brand-primary' : 'text-text-secondary hover:bg-surface-hover'}`}>Todos</button><button type="button" onClick={() => setStatus('OPEN')} className={`rounded-md px-4 py-2 text-sm font-semibold ${filters.status === 'OPEN' ? 'bg-brand-primary/15 text-brand-primary' : 'text-text-secondary hover:bg-surface-hover'}`}>Abiertos</button><button type="button" onClick={() => setStatus('RESOLVED')} className={`rounded-md px-4 py-2 text-sm font-semibold ${filters.status === 'RESOLVED' ? 'bg-brand-primary/15 text-brand-primary' : 'text-text-secondary hover:bg-surface-hover'}`}>Resueltos</button></div><Button onClick={onCreate}><Plus size={17} />Registrar incidente</Button></div></div><div className="mb-4 flex flex-wrap gap-6 border-b border-border-subtle pb-4 text-sm"><span className="border-l-2 border-brand-primary pl-3"><b className="text-lg text-text-primary">{(summary.open || 0) + (summary.in_progress || 0)}</b> <span className="text-text-secondary">abiertos</span></span><span className="border-l-2 border-warning pl-3"><b className="text-lg text-warning">{summary.in_progress || 0}</b> <span className="text-text-secondary">requiere atención</span></span><span className="border-l-2 border-danger pl-3"><b className="text-lg text-danger">{summary.critical || 0}</b> <span className="text-text-secondary">críticos</span></span></div><div className="mb-5 grid gap-3 lg:grid-cols-[minmax(180px,.8fr)_minmax(220px,1fr)_auto]"><label className="sr-only" htmlFor="incident-severity">Severidad</label><select id="incident-severity" value={filters.severity} onChange={(event) => onFiltersChange({ severity: event.target.value })} className="h-11 rounded-xl border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Todas las severidades</option><option value="CRITICAL">Crítica</option><option value="HIGH">Alta</option><option value="MEDIUM">Media</option><option value="LOW">Baja</option></select><div className="relative"><Search size={18} className="absolute left-3 top-3 text-text-muted" /><input aria-label="Buscar incidentes" value={filters.search} onChange={(event) => onFiltersChange({ search: event.target.value })} placeholder="Buscar incidentes..." className="h-11 w-full rounded-xl border border-border bg-input-background pl-10 pr-3 text-sm text-text-primary outline-none focus:border-brand-green" /></div></div><div className="grid min-h-[430px] overflow-hidden rounded-2xl border border-border bg-surface xl:grid-cols-[minmax(0,1fr)_25rem]"><div className="min-w-0 overflow-x-auto">{loading ? <p className="p-10 text-center text-sm text-text-muted">Cargando incidentes...</p> : incidents.length ? <div className="min-w-[720px]"><div className="grid grid-cols-[minmax(260px,2fr)_130px_150px_120px_150px_36px] border-b border-border-subtle bg-surface-hover/50 px-5 py-3 text-xs font-semibold text-text-secondary"><span>Incidente</span><span>Estado</span><span>Zona / contexto</span><span>Reportado</span><span>Asignado a</span><span /></div>{incidents.map((incident) => { const isSelected = selected?.id === incident.id; const isResolved = incident.status === 'RESOLVED'; return <button type="button" key={incident.id} onClick={() => setSelectedId(incident.id)} className={`grid w-full grid-cols-[minmax(260px,2fr)_130px_150px_120px_150px_36px] items-center border-b border-border-subtle px-5 py-4 text-left transition ${isSelected ? 'bg-brand-primary/10 shadow-[inset_3px_0_0_0_var(--color-brand-primary)]' : 'hover:bg-surface-hover'}`}><span className="min-w-0"><span className={`mr-3 inline-block h-10 w-1 rounded-full align-middle ${incident.severity === 'CRITICAL' ? 'bg-danger' : isResolved ? 'bg-brand-primary' : 'bg-warning'}`} /><span className="inline-block max-w-[calc(100%-1.5rem)] align-middle"><span className="block truncate text-sm font-bold text-text-primary">{incident.title}</span><span className="mt-1 block truncate text-xs text-text-secondary">{incident.description || INCIDENT_TYPE_LABELS[incident.type] || 'Incidente operativo'}</span></span></span><span><Badge variant={isResolved ? 'success' : incident.status === 'IN_PROGRESS' ? 'info' : 'warning'}>{INCIDENT_STATUS_LABELS[incident.status] || incident.status}</Badge></span><span className="truncate text-sm text-text-primary">{incident.zone_name || incident.location_name || 'Sin ubicación'}</span><span className="text-sm text-text-secondary">{formatRelative(incident.occurred_at)}</span><span className="truncate text-sm text-text-primary">{incident.assigned_staff_name || 'Sin asignar'}</span><span className="text-lg text-text-muted">›</span></button>; })}</div> : <EmptyState icon={AlertTriangle} title="No hay incidentes" message="Los incidentes activos y recientes aparecerán aquí." compact />}</div><aside className="border-t border-border-subtle bg-background p-5 xl:border-l xl:border-t-0">{selected ? <div><div className="flex items-start justify-between gap-3"><span className={`flex h-12 w-12 items-center justify-center rounded-full ${selected.severity === 'CRITICAL' ? 'bg-danger/15 text-danger' : 'bg-warning/15 text-warning'}`}><AlertTriangle size={24} /></span><button type="button" onClick={() => setSelectedId(null)} className="text-xl text-text-muted hover:text-text-primary">×</button></div><h3 className="mt-4 text-xl font-bold text-text-primary">{selected.title}</h3><p className="mt-1 text-sm text-text-secondary">{selected.description || 'Sin descripción adicional.'}</p><div className="mt-4 flex gap-2"><Badge variant={selected.severity === 'CRITICAL' ? 'error' : selected.severity === 'HIGH' ? 'warning' : 'default'}>{INCIDENT_SEVERITY_LABELS[selected.severity] || selected.severity}</Badge><span className="text-sm text-text-secondary">Reportado {formatRelative(selected.occurred_at)}</span></div><div className="mt-6 grid gap-4"><div><p className="text-xs text-text-secondary">Estado</p><p className="mt-1 font-semibold text-text-primary">{INCIDENT_STATUS_LABELS[selected.status] || selected.status}</p></div><div><p className="text-xs text-text-secondary">Asignado a</p><p className="mt-1 font-semibold text-text-primary">{selected.assigned_staff_name || 'Sin asignar'}</p></div><div><p className="text-xs text-text-secondary">Zona / Contexto</p><p className="mt-1 font-semibold text-text-primary">{selected.zone_name || selected.location_name || 'Sin ubicación registrada'}</p></div></div><Button className="mt-7 w-full" onClick={() => onOpen(selected)}>{selected.status === 'RESOLVED' ? 'Ver detalle' : 'Gestionar incidente'}</Button></div> : <EmptyState icon={AlertTriangle} title="Seleccioná un incidente" message="Los detalles aparecerán aquí." compact />}</aside></div></section>;
}

function AttentionRequiredPanel({ incidents = [], alerts = [], count, onOpenIncident, onOpenAlerts }) {
  const items = buildAttentionItems(incidents, alerts);
  return <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm" aria-labelledby="attention-required-title">
    <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4"><div><h2 id="attention-required-title" className="flex items-center gap-2 text-lg font-bold text-text-primary"><AlertTriangle size={20} className="text-danger" />Atención requerida</h2><p className="mt-0.5 text-sm text-text-secondary">Incidentes abiertos y alertas automáticas pendientes.</p></div>{count > 0 && <span className="rounded-full bg-semantic-error/10 px-2 py-1 text-xs font-bold text-danger">{count}</span>}</div>
    {items.length ? <div className="divide-y divide-border-subtle">{items.map((item) => <button key={item.id} type="button" onClick={() => item.kind === 'incident' ? onOpenIncident(item.entityId) : onOpenAlerts()} className="flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-surface-hover"><span className={`mt-0.5 h-2.5 w-2.5 rounded-full ${item.severity === 'CRITICAL' ? 'bg-danger' : 'bg-warning'}`} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{item.title}</span><span className="mt-0.5 block truncate text-xs text-text-secondary">{item.message || (item.kind === 'incident' ? 'Incidente abierto' : 'Alerta automática')}</span></span><span className="shrink-0 text-xs text-text-muted">{formatRelative(item.occurredAt)}</span></button>)}</div> : <div className="flex min-h-40 flex-col items-center justify-center px-5 py-8 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-text-muted/50 text-text-muted"><CheckCircle2 size={23} /></span><p className="mt-4 font-bold text-text-primary">Todo en orden.</p><p className="mt-1 text-sm text-text-secondary">No hay acciones pendientes.</p></div>}
    <div className="border-t border-border-subtle px-5 py-3"><button type="button" onClick={onOpenAlerts} className="text-sm font-semibold text-brand-primary hover:underline">Gestionar alertas automáticas</button></div>
  </section>;
}

function TeamStatusPanel({ eventId, refreshKey, onViewAll, onViewMap }) {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { setLoading(true); try { const response = await api.get(`/api/events/${eventId}/locations`); setLocations(buildLatestLocations(response.data.data?.locations || [])); } catch { setLocations([]); } finally { setLoading(false); } }, [eventId]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const staff = useMemo(() => buildViewLocations(locations, Date.now()).slice(0, 4), [locations]);
  return <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm" aria-labelledby="team-status-title">
    <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4"><div><h2 id="team-status-title" className="flex items-center gap-2 text-lg font-bold text-text-primary"><Users size={20} className="text-brand-primary" />Estado del equipo</h2><p className="mt-0.5 text-sm text-text-secondary">Ubicación y señal del staff en campo.</p></div><button type="button" onClick={onViewAll} className="shrink-0 text-sm font-semibold text-brand-primary hover:underline">Ver todos</button></div>
    {loading ? <p className="px-5 py-10 text-center text-sm text-text-muted">Actualizando equipo...</p> : staff.length ? <div className="divide-y divide-border-subtle">{staff.map((member) => { const hasPosition = member.latitude != null && member.longitude != null; const active = member.location_status === 'active'; return <div key={member.staff_id} className="flex items-center gap-3 px-5 py-3"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${active ? 'bg-brand-primary' : 'bg-text-muted'}`} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-text-primary">{member.full_name || 'Staff'}</p><p className="truncate text-xs text-text-secondary">{member.checkpoint_name || member.zone_name || member.role || 'Sin ubicación asignada'}</p></div><div className="hidden min-w-24 sm:block"><p className={`text-xs font-semibold ${active ? 'text-brand-primary' : 'text-text-secondary'}`}>{LOCATION_STATUS_LABELS[member.location_status] || 'Sin señal'}</p></div><button type="button" disabled={!hasPosition} onClick={() => onViewMap(member.staff_id)} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-primary disabled:text-text-muted"><MapPin size={14} /> <span className="hidden lg:inline">Ver en mapa</span></button></div>; })}</div> : <div className="px-5 py-10"><EmptyState icon={Users} title="Sin staff operativo" message="El staff con acceso al evento aparecerá aquí." compact /></div>}
  </section>;
}

function IncidentForm({ open, onClose, onSubmit, staff, loading, error, defaultCenter, targetStaff }) {
  const [form, setForm] = useState({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', latitude: '', longitude: '', assignedStaffId: '', evidence: null });
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => { if (open) setForm({ type: 'OTHER', severity: 'MEDIUM', title: '', description: '', latitude: '', longitude: '', assignedStaffId: targetStaff?.staff_id || targetStaff?.id || '', evidence: null }); }, [open, targetStaff]);
  useEffect(() => { if (!form.evidence) { setPreviewUrl(''); return undefined; } const url = URL.createObjectURL(form.evidence); setPreviewUrl(url); return () => URL.revokeObjectURL(url); }, [form.evidence]);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const setEvidence = (event) => update('evidence', event.target.files?.[0] || null);
  return <><Dialog isOpen={open} onClose={() => !loading && onClose()} title="Nuevo incidente" description="Registrá un problema operativo real del evento." size="wide"><div className="grid gap-4 md:grid-cols-2"><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Tipo<select value={form.type} onChange={(event) => update('type', event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="MEDICAL">Médico</option><option value="SECURITY">Seguridad</option><option value="LOGISTICS">Logística</option><option value="LOST_PERSON">Persona perdida</option><option value="VEHICLE">Vehículo</option><option value="INFRASTRUCTURE">Infraestructura</option><option value="OTHER">Otro</option></select></label><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Severidad<select value={form.severity} onChange={(event) => update('severity', event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary"><option value="LOW">Baja</option><option value="MEDIUM">Media</option><option value="HIGH">Alta</option><option value="CRITICAL">Crítica</option></select></label></div><Input label="Título" required maxLength={120} value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="Ej. Problema en acceso norte" /><label className="mt-4 block text-xs font-medium uppercase tracking-wider text-text-secondary">Descripción<textarea maxLength={2000} rows={4} value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Qué ocurrió y qué se necesita hacer" className="mt-1.5 w-full resize-y rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-green" /></label><label className="mt-4 block text-xs font-medium uppercase tracking-wider text-text-secondary">Asignar a staff<select value={form.assignedStaffId} onChange={(event) => update('assignedStaffId', event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Sin asignar</option>{staff.map((member) => <option key={member.id} value={member.id}>{member.full_name} · {member.role || 'staff'}</option>)}</select></label><div className="mt-4 rounded-xl border border-border-subtle bg-background p-3"><div className="mb-2 flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-xs font-semibold text-text-secondary"><MapPin size={14} />Ubicación <span className="font-normal text-text-muted">(opcional)</span></div>{form.latitude && form.longitude && <button type="button" className="text-xs font-semibold text-danger" onClick={() => { update('latitude', ''); update('longitude', ''); }}>Quitar</button>}</div>{form.latitude && form.longitude ? <div className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2"><span className="text-sm text-text-primary">Punto seleccionado</span><Button type="button" variant="secondary" size="compact" onClick={() => setLocationPickerOpen(true)}>Cambiar ubicación</Button></div> : <Button type="button" variant="secondary" size="compact" onClick={() => setLocationPickerOpen(true)}><MapPin size={14} />Agregar ubicación</Button>}<p className="mt-2 text-xs text-text-muted">Elegí el punto en el mapa o usá tu ubicación actual.</p></div><div className="mt-4 rounded-xl border border-border-subtle bg-background p-3"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Evidencia <span className="font-normal normal-case text-text-muted">(opcional)</span></p><p className="mt-1 text-xs text-text-muted">Adjuntá una imagen para documentar lo ocurrido.</p></div>{form.evidence && <button type="button" className="text-xs font-semibold text-danger" onClick={() => update('evidence', null)}>Quitar</button>}</div>{form.evidence ? <div className="mt-3 flex items-center gap-3 rounded-lg bg-surface p-2"><img src={previewUrl} alt="Vista previa de evidencia" className="h-16 w-16 rounded-md object-cover" /><span className="min-w-0 truncate text-xs text-text-primary">{form.evidence.name}</span></div> : <div className="mt-3 flex flex-wrap gap-2"><label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-semibold text-text-primary hover:border-brand-green">Tomar foto<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={setEvidence} /></label><label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-semibold text-text-primary hover:border-brand-green">Elegir imagen<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={setEvidence} /></label></div>}</div>{error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}<div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button><Button onClick={() => onSubmit(form)} isLoading={loading}>Crear incidente</Button></div></Dialog><IncidentLocationPicker open={locationPickerOpen} value={form.latitude && form.longitude ? { latitude: form.latitude, longitude: form.longitude } : null} defaultCenter={defaultCenter} busy={loading} onClose={() => setLocationPickerOpen(false)} onConfirm={(location) => { update('latitude', String(location.latitude)); update('longitude', String(location.longitude)); setLocationPickerOpen(false); }} /></>;
}

function IncidentEvidence({ eventId, incident, onChanged, initialFile = null }) {
  const { allowed } = useFeatureEntitlement(eventId, FEATURE_CODES.FILE_UPLOADS);
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryFile, setRetryFile] = useState(initialFile);
  const load = useCallback(async () => { if (!incident?.id) return; try { const response = await api.get(`/api/events/${eventId}/incidents/${incident.id}/evidence`); const evidence = response.data.data?.items || []; const resolved = await Promise.all(evidence.map(async (item) => { try { const access = await api.get(`/api/events/${eventId}/incidents/${incident.id}/evidence/${item.id}/access`); return { ...item, url: access.data.data.url }; } catch { return item; } })); setItems(resolved); } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No pudimos cargar la evidencia.'); } }, [eventId, incident?.id]);
  useEffect(() => { void load(); }, [load]);
  const upload = async (file) => { if (!file) return; setBusy(true); setError(''); const body = new FormData(); body.append('file', file); try { await api.post(`/api/events/${eventId}/incidents/${incident.id}/evidence`, body, { headers: { 'Content-Type': 'multipart/form-data' } }); setRetryFile(null); await load(); onChanged?.(); } catch (requestError) { const code = requestError.response?.data?.error?.code; setRetryFile(file); setError(code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 5 MB.' : requestError.response?.data?.error?.message || 'No se pudo subir la evidencia.'); } finally { setBusy(false); } };
  const remove = async (item) => { setBusy(true); setError(''); try { await api.delete(`/api/events/${eventId}/incidents/${incident.id}/evidence/${item.id}`); await load(); onChanged?.(); } catch (requestError) { setError(requestError.response?.data?.error?.message || 'No se pudo quitar la evidencia.'); } finally { setBusy(false); } };
  const closed = ['RESOLVED', 'CANCELLED'].includes(incident?.status);
  return <section className="mt-5 border-t border-border-subtle pt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold text-text-primary">Evidencia</h3>{!closed && allowed && <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold text-white"><Upload size={14} />{busy ? 'Subiendo...' : 'Agregar evidencia'}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} /></label>}</div>{retryFile && !busy && <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-semantic-error/30 bg-semantic-error/5 p-3"><p className="min-w-0 truncate text-xs text-text-secondary">Evidencia pendiente: {retryFile.name}</p><Button size="compact" variant="secondary" onClick={() => void upload(retryFile)}>Reintentar</Button></div>}{!closed && !allowed && <p className="mt-2 text-xs text-text-secondary">La evidencia requiere el complemento de archivos. El incidente sigue disponible sin esta función.</p>}{error && <p className="mt-2 text-xs text-danger" role="alert">{error}</p>}{items.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{items.map((item) => <article key={item.id} className="rounded-xl border border-border-subtle bg-background p-2"><div className="mb-2 flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-semibold text-text-primary">{item.originalName}</p><p className="text-[11px] text-text-muted">{item.mimeType === 'application/pdf' ? 'PDF' : 'Imagen'} · {(item.sizeBytes / 1024 / 1024).toFixed(2)} MB</p></div>{!closed && user?.role !== 'staff' && <button type="button" aria-label={`Quitar ${item.originalName}`} onClick={() => void remove(item)} disabled={busy} className="text-text-muted hover:text-danger"><Trash2 size={14} /></button>}</div>{item.url ? <MediaPreview url={item.url} alt={item.originalName} className="max-h-40" /> : <div className="flex items-center gap-2 p-3 text-xs text-text-muted"><FileText size={16} />Archivo no disponible</div>}<p className="mt-2 text-[11px] text-text-muted">{item.uploadedBy?.name || 'Administrador'}</p></article>)}</div> : !error && <p className="mt-2 text-xs text-text-secondary">No hay evidencia adjunta.</p>}</section>;
}

function IncidentDetail({ detail, staff, loading, onClose, onUpdate, eventId, initialFile = null, onEvidenceChanged }) {
  const incident = detail?.incident;
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  useEffect(() => { if (incident) { setResolutionNotes(incident.resolution_notes || ''); setCancelReason(incident.cancel_reason || ''); setAssignedStaffId(incident.assigned_staff_id || ''); } }, [incident]);
  if (!incident) return null;
  const closed = ['RESOLVED', 'CANCELLED'].includes(incident.status);
  return <Dialog isOpen={!!incident} onClose={onClose} title={incident.title} description={`${INCIDENT_TYPE_LABELS[incident.type] || incident.type} · ${INCIDENT_SEVERITY_LABELS[incident.severity] || incident.severity}`} size="wide"><div className="flex flex-wrap gap-2"><Badge variant={incident.severity === 'CRITICAL' ? 'error' : incident.severity === 'HIGH' ? 'warning' : 'default'}>{INCIDENT_SEVERITY_LABELS[incident.severity]}</Badge><Badge variant={INCIDENT_STATUS_VARIANTS[incident.status] || 'default'}>{INCIDENT_STATUS_LABELS[incident.status]}</Badge></div><p className="mt-4 whitespace-pre-wrap text-sm text-text-secondary">{incident.description || 'Sin descripción.'}</p>{incident.latitude != null && <p className="mt-3 text-xs text-text-muted"><MapPin size={13} className="mr-1 inline" />Ubicación registrada en el mapa.</p>}<div className="mt-5 grid gap-4 md:grid-cols-2"><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Asignado<select disabled={closed || loading} value={assignedStaffId} onChange={(event) => setAssignedStaffId(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Sin asignar</option>{staff.map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select></label><div className="text-xs text-text-secondary"><span className="font-medium uppercase tracking-wider">Creado por</span><p className="mt-2 text-sm text-text-primary">{incident.created_by_name || 'Administrador'} · {formatDate(incident.occurred_at)}</p></div></div>{!closed && <div className="mt-5 space-y-3"><Button variant="secondary" size="compact" disabled={loading} onClick={() => onUpdate({ assignedStaffId })}><UserRound size={14} />Guardar asignación</Button><div className="flex flex-wrap gap-2"><Button size="compact" variant="secondary" disabled={loading || incident.status !== 'OPEN'} onClick={() => onUpdate({ status: 'IN_PROGRESS' })}>Marcar en progreso</Button><Button size="compact" disabled={loading} onClick={() => onUpdate({ status: 'RESOLVED', resolutionNotes })}>Resolver</Button><Button size="compact" variant="danger" disabled={loading} onClick={() => onUpdate({ status: 'CANCELLED', cancelReason })}>Cancelar incidente</Button></div><textarea value={incident.status === 'IN_PROGRESS' ? resolutionNotes : cancelReason} onChange={(event) => incident.status === 'IN_PROGRESS' ? setResolutionNotes(event.target.value) : setCancelReason(event.target.value)} placeholder={incident.status === 'IN_PROGRESS' ? 'Nota de resolución (obligatoria al resolver)' : 'Motivo de cancelación (opcional)'} rows={3} className="w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-green" /></div>}{closed && <div className="mt-5 rounded-xl bg-background p-3 text-sm text-text-secondary">{incident.status === 'RESOLVED' ? `Resuelto: ${incident.resolution_notes || 'Sin notas.'}` : `Cancelado: ${incident.cancel_reason || 'Sin motivo.'}`}</div>}<IncidentEvidence eventId={eventId} incident={incident} initialFile={initialFile} onChanged={onEvidenceChanged} /><div className="mt-6 border-t border-border-subtle pt-4"><h3 className="text-sm font-bold text-text-primary">Actividad del incidente</h3><div className="mt-3 space-y-2">{detail?.history?.map((event) => <div key={event.id} className="flex justify-between gap-3 text-xs text-text-secondary"><span>{event.type.replace('INCIDENT_', '').replaceAll('_', ' ')}</span><span>{formatDate(event.occurred_at)}</span></div>)}</div></div></Dialog>;
}

function RouteAssignmentDialog({ eventId, route, open, onClose, onChanged }) {
  const [staff, setStaff] = useState([]);
  const [assignedStaff, setAssignedStaff] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!route?.id) return;
    setLoading(true); setError('');
    try {
      const [routeResponse, staffResponse] = await Promise.all([
        api.get(`/api/events/${eventId}/operations/routes/${route.id}`),
        api.get(`/api/events/${eventId}/staff`),
      ]);
      const routeData = routeResponse.data.data?.route || {};
      setAssignedStaff(routeData.assignedStaff || routeData.assigned_staff || []);
      setStaff(staffResponse.data.data?.staff || staffResponse.data.data?.items || staffResponse.data.data || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar las asignaciones de la ruta.');
    } finally { setLoading(false); }
  }, [eventId, route?.id]);

  useEffect(() => { if (open) void load(); }, [load, open]);

  const changeAssignment = async (staffId, assigned) => {
    if (route.status === 'ACTIVE' && !window.confirm('Esta ruta está activa. El cambio será visible inmediatamente en Operación en vivo. ¿Continuar?')) return;
    setBusyStaffId(staffId); setError('');
    try {
      const action = assigned ? 'post' : 'delete';
      await api[action](`/api/events/${eventId}/operations/routes/${route.id}/staff/${staffId}`);
      await load();
      onChanged?.();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos actualizar la asignación.');
    } finally { setBusyStaffId(''); }
  };

  const assignedIds = new Set(assignedStaff.map((member) => String(member.id || member.staff_id)));
  const availableStaff = staff.filter((member) => member.status === 'active' && !assignedIds.has(String(member.id)));
  const closed = ['COMPLETED', 'CANCELLED'].includes(route?.status);
  return <Dialog isOpen={open} onClose={onClose} title={`Asignaciones · ${route?.name || 'Ruta'}`} description="Definí quién está operando esta ruta. Las asignaciones no cambian el progreso de checkpoints." size="wide">
    {loading ? <p className="py-6 text-center text-sm text-text-muted">Cargando asignaciones...</p> : <>
      {error && <p className="mb-4 text-sm text-danger" role="alert">{error}</p>}
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs font-medium uppercase tracking-wider text-text-secondary">Asignar staff
          <select value={selectedStaffId} onChange={(event) => setSelectedStaffId(event.target.value)} disabled={closed || Boolean(busyStaffId)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm normal-case text-text-primary">
            <option value="">Seleccionar staff activo</option>
            {availableStaff.map((member) => <option key={member.id} value={member.id}>{member.full_name || member.displayName || 'Staff'}</option>)}
          </select>
        </label>
        <Button size="compact" disabled={closed || !selectedStaffId || Boolean(busyStaffId)} onClick={() => { void changeAssignment(selectedStaffId, true); setSelectedStaffId(''); }}><Plus size={14} />Asignar</Button>
      </div>
      <div className="mt-5">
        <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">Staff asignado ({assignedStaff.length})</p>
        {assignedStaff.length ? <div className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-background">{assignedStaff.map((member) => <div key={member.id || member.staff_id} className="flex items-center justify-between gap-3 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{member.displayName || member.full_name || 'Staff'}</p><p className="text-[11px] text-text-muted">{member.active === false ? 'Ya no está activo en el evento' : 'Activo en el evento'}</p></div><Button variant="ghost" size="compact" disabled={closed || busyStaffId === (member.id || member.staff_id)} onClick={() => void changeAssignment(member.id || member.staff_id, false)}>Quitar</Button></div>)}</div> : <p className="mt-2 rounded-xl border border-dashed border-border p-4 text-sm text-text-secondary">Todavía no hay staff asignado a esta ruta.</p>}
      </div>
      {closed && <p className="mt-4 text-xs text-text-muted">Las rutas completadas o canceladas son de solo lectura.</p>}
    </>}
  </Dialog>;
}

function RoutePanel({ eventId, routes, checkpoints, onCreate, onEdit, onCreateCheckpoint, onSelect, onCommand, onAssignmentsChanged }) {
  const [assignmentRoute, setAssignmentRoute] = useState(null);
  return <><PreviewPanel title="Rutas" icon={RouteIcon} action={<Button size="compact" onClick={onCreate}><Plus size={14} /> Nueva</Button>}>
    {routes.length ? <div className="space-y-2">{routes.map((route) => <div key={route.id} className="rounded-xl border border-border-subtle bg-background p-3"><button type="button" onClick={() => onSelect(route)} className="w-full text-left"><div className="flex items-start justify-between gap-2"><span className="truncate text-sm font-semibold text-text-primary">{route.name}</span><Badge variant={route.status === 'ACTIVE' ? 'success' : route.status === 'CANCELLED' ? 'default' : 'info'}>{route.status}</Badge></div><div className="mt-2 flex items-center justify-between text-xs text-text-secondary"><span>{route.progress?.contiguous || 0}/{route.progress?.total || route.checkpoint_items?.length || 0} checkpoints</span><span>{route.progress?.percentage || 0}% · {route.assignedStaffCount || 0} staff</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-brand-primary" style={{ width: `${route.progress?.percentage || 0}%` }} /></div></button><div className="mt-3 flex flex-wrap gap-2"><Button type="button" variant="secondary" size="compact" onClick={() => setAssignmentRoute(route)}>Asignaciones</Button><Button type="button" variant="secondary" size="compact" onClick={() => onEdit(route)}>Modificar</Button>{route.status === 'DRAFT' && <Button type="button" size="compact" onClick={() => onCommand(route, 'activate')}>Activar</Button>}{route.status === 'ACTIVE' && <Button type="button" size="compact" variant="secondary" onClick={() => onCommand(route, 'complete')}>Marcar completada</Button>}<Button type="button" variant="danger" size="compact" onClick={() => onCommand(route, 'delete')}>Borrar</Button></div></div>)}</div> : <EmptyState icon={RouteIcon} title="Todavía no hay rutas configuradas" message={checkpoints.length < 2 ? 'Necesitás al menos dos checkpoints para crear una ruta.' : 'Creá una ruta para ordenar el recorrido operativo.'} compact />}
    {!routes.length && checkpoints.length < 2 && onCreateCheckpoint && <Button type="button" variant="secondary" size="compact" className="mt-3" onClick={onCreateCheckpoint}><MapPin size={14} /> Crear checkpoint en el mapa</Button>}
  </PreviewPanel><RouteAssignmentDialog eventId={eventId} route={assignmentRoute} open={Boolean(assignmentRoute)} onClose={() => setAssignmentRoute(null)} onChanged={onAssignmentsChanged} />
  </>;
}

function RouteCreator({ open, onClose, checkpoints, loading, error, onSubmit, route = null }) {
  const [form, setForm] = useState({ name: '', description: '', ids: [] });
  useEffect(() => { if (open) setForm({ name: route?.name || '', description: route?.description || '', ids: (route?.checkpoint_items || []).map((item) => String(item.checkpointId)) }); }, [open, route]);
  const toggle = (id) => setForm((current) => ({ ...current, ids: current.ids.includes(id) ? current.ids.filter((item) => item !== id) : [...current.ids, id] }));
  const move = (index, delta) => setForm((current) => { const ids = [...current.ids]; const next = index + delta; if (next < 0 || next >= ids.length) return current; [ids[index], ids[next]] = [ids[next], ids[index]]; return { ...current, ids }; });
  return <Dialog isOpen={open} onClose={() => !loading && onClose()} title={route ? 'Modificar ruta' : 'Nueva ruta'} description="Seleccioná al menos dos checkpoints y ordenalos para calcular un recorrido real sobre calles." size="wide"><Input label="Nombre" required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ej. Ruta Norte" /><Input label="Descripción (opcional)" maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Indicaciones breves" /><div className="mt-4"><p className="text-xs font-medium uppercase tracking-wider text-text-secondary">Checkpoints en orden</p><div className="mt-2 space-y-2">{checkpoints.map((checkpoint) => { const index = form.ids.indexOf(String(checkpoint.id)); return <div key={checkpoint.id} className="flex items-center gap-2 rounded-lg border border-border-subtle p-2"><input type="checkbox" checked={index >= 0} onChange={() => toggle(String(checkpoint.id))} /><span className="flex-1 text-sm text-text-primary">{checkpoint.name}</span>{index >= 0 && <><span className="text-xs text-text-muted">#{index + 1}</span><button type="button" aria-label="Subir checkpoint" onClick={() => move(index, -1)}><ArrowUp size={14} /></button><button type="button" aria-label="Bajar checkpoint" onClick={() => move(index, 1)}><ArrowDown size={14} /></button></>}</div>; })}</div></div>{error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}<p className="mt-4 text-xs text-text-muted">El recorrido se calcula al guardar y seguirá la red vial. Si no se encuentra un trayecto válido, la ruta no se guardará.</p><div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button><Button onClick={() => onSubmit({ ...form })} isLoading={loading} disabled={form.ids.length < 2 || !form.name.trim()}>{route ? 'Guardar cambios' : 'Guardar ruta'}</Button></div></Dialog>;
}

const VEHICLE_TYPE_LABELS = { BUS: 'Bus', VAN: 'Van', CAR: 'Auto', MOTORCYCLE: 'Moto', AMBULANCE: 'Ambulancia', TRUCK: 'Camión', SUPPORT: 'Apoyo', OTHER: 'Otro' };
function VehiclePanel({ eventId }) {
  const [vehicles, setVehicles] = useState([]); const [staff, setStaff] = useState([]); const [routes, setRoutes] = useState([]); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [form, setForm] = useState({ name: '', type: 'SUPPORT', identifier: '', responsibleStaffId: '', routeId: '', trackerMode: 'NONE', trackerStaffId: '', status: 'ACTIVE' });
  const load = useCallback(async () => { try { const [v, s, r] = await Promise.all([api.get(`/api/events/${eventId}/operations/vehicles`), api.get(`/api/events/${eventId}/staff`), api.get(`/api/events/${eventId}/operations/routes`)]); setVehicles(v.data.data?.items || []); setStaff(s.data.data?.items || s.data.data || []); setRoutes(r.data.data?.items || []); } catch (e) { setError(e.response?.data?.error?.message || 'No pudimos cargar los vehículos.'); } }, [eventId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let cancelled = false;
    api.get(`/api/events/${eventId}/operations/vehicles/positions`).then((response) => {
      if (cancelled) return;
      const byId = new Map((response.data.data?.items || []).map((item) => [item.id, item.tracking]));
      setVehicles((current) => current.map((item) => ({ ...item, tracking: byId.get(item.id) || item.tracking })));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [eventId]);
  const create = async () => { setBusy(true); setError(''); try { await api.post(`/api/events/${eventId}/operations/vehicles`, { ...form, responsibleStaffId: form.responsibleStaffId || null, routeId: form.routeId || null, trackerStaffId: form.trackerMode === 'STAFF_PHONE' ? form.trackerStaffId || null : null }); setOpen(false); setForm({ name: '', type: 'SUPPORT', identifier: '', responsibleStaffId: '', routeId: '', trackerMode: 'NONE', trackerStaffId: '', status: 'ACTIVE' }); await load(); } catch (e) { setError(e.response?.data?.error?.message || 'No pudimos guardar el vehículo.'); } finally { setBusy(false); } };
  return <><VehicleOfflineAlertSettings eventId={eventId} /><PreviewPanel title="Vehículos" icon={Truck} action={<Button size="compact" onClick={() => setOpen(true)}><Plus size={14} /> Agregar</Button>}>{error && <p className="mb-3 text-xs text-danger">{error}</p>}{vehicles.length ? <div className="space-y-2">{vehicles.map((vehicle) => <div key={vehicle.id} className="rounded-xl border border-border-subtle bg-background p-3"><div className="flex items-start justify-between gap-2"><p className="truncate text-sm font-semibold text-text-primary">{vehicle.name}</p><Badge variant={vehicle.status === 'ACTIVE' ? 'success' : 'default'}>{vehicle.status}</Badge></div><p className="mt-1 text-xs text-text-secondary">{VEHICLE_TYPE_LABELS[vehicle.type] || vehicle.type}{vehicle.identifier ? ` · ${vehicle.identifier}` : ''}</p><p className="mt-1 text-xs text-text-muted">{vehicle.responsibleStaff?.displayName || 'Sin responsable'} · {vehicle.route?.name || 'Sin ruta'} · {vehicle.tracker.mode === 'STAFF_PHONE' ? `Tracker: ${vehicle.tracker.staff?.displayName || 'staff'}` : 'Sin tracker'}</p></div>)}</div> : <EmptyState icon={Truck} title="Todavía no hay vehículos configurados" message="Agregá vehículos del evento cuando el entitlement esté disponible." compact />}<Dialog isOpen={open} onClose={() => !busy && setOpen(false)} title="Agregar vehículo" description="Configurá el vehículo operativo sin iniciar tracking todavía." size="wide"><Input label="Nombre" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Ambulancia Norte" /><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Tipo<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary">{Object.entries(VEHICLE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Input label="Matrícula / identificador" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} /></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Conductor / responsable<select value={form.responsibleStaffId} onChange={(e) => setForm({ ...form, responsibleStaffId: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Sin asignar</option>{staff.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></label><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Ruta<select value={form.routeId} onChange={(e) => setForm({ ...form, routeId: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Sin ruta</option>{routes.filter((r) => ['DRAFT', 'ACTIVE'].includes(r.status)).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Tracker<select value={form.trackerMode} onChange={(e) => setForm({ ...form, trackerMode: e.target.value, trackerStaffId: '' })} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="NONE">Sin tracker</option><option value="STAFF_PHONE">Teléfono de staff</option></select></label>{form.trackerMode === 'STAFF_PHONE' && <label className="text-xs font-medium uppercase tracking-wider text-text-secondary">Staff tracker<select value={form.trackerStaffId} onChange={(e) => setForm({ ...form, trackerStaffId: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Seleccionar</option>{staff.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></label>}</div>{error && <p className="mt-4 text-sm text-danger">{error}</p>}<div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button><Button onClick={() => void create()} disabled={busy || !form.name.trim() || (form.trackerMode === 'STAFF_PHONE' && !form.trackerStaffId)} isLoading={busy}>Guardar</Button></div></Dialog></PreviewPanel></>;
}

export default function LiveOperationsPage() {
  const toast = useToast();
  const { eventId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const basePath = `/event/${eventId}/operations`;
  const activeView = location.pathname.slice(basePath.length).replace(/^\/+|\/+$/g, '') || 'overview';
  const validViews = ['overview', 'map', 'staff', 'incidents', 'alerts', 'routes', 'vehicles', 'activity'];
  const needsIncidents = ['incidents', 'map'].includes(activeView);
  const needsRoutes = ['map', 'staff', 'routes'].includes(activeView);
  const vehicleEntitlement = useFeatureEntitlement(eventId, FEATURE_CODES.VEHICLE_TRACKING);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connectionState, setConnectionState] = useState('connecting');
  const [incidents, setIncidents] = useState([]);
  const [incidentFilters, setIncidentFilters] = useState({ status: '', severity: '', search: '' });
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentError, setIncidentError] = useState('');
  const [incidentFormOpen, setIncidentFormOpen] = useState(false);
  const [incidentTargetStaff, setIncidentTargetStaff] = useState(null);
  const [incidentDetail, setIncidentDetail] = useState(null);
  const [incidentEvidenceRetry, setIncidentEvidenceRetry] = useState(null);
  const [incidentActionLoading, setIncidentActionLoading] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [staffLoaded, setStaffLoaded] = useState(false);
  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0);
  const [alertRefreshKey, setAlertRefreshKey] = useState(0);
  const [routes, setRoutes] = useState([]);
  const [routeCheckpoints, setRouteCheckpoints] = useState([]);
  const [checkpointSummaryLoading, setCheckpointSummaryLoading] = useState(false);
  const [checkpointSummaryError, setCheckpointSummaryError] = useState('');
  const [routeCreatorOpen, setRouteCreatorOpen] = useState(false);
  const [routeEditor, setRouteEditor] = useState(null);
  const [routeError, setRouteError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [staffRefreshKey, setStaffRefreshKey] = useState(0);
  const [activityFilter, setActivityFilter] = useState('all');
  const createIncidentKeyRef = useRef(null);

  const loadOverview = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true); else setRefreshing(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/operations/overview`);
      setOverview(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar el estado operacional.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId]);

  const loadIncidents = useCallback(async () => {
    setIncidentsLoading(true);
    setIncidentError('');
    try {
      const params = Object.fromEntries(Object.entries(incidentFilters).filter(([, value]) => value));
      const response = await api.get(`/api/events/${eventId}/incidents`, { params });
      setIncidents(response.data.data?.items || []);
    } catch (requestError) {
      setIncidentError(requestError.response?.data?.error?.message || 'No pudimos cargar los incidentes.');
    } finally { setIncidentsLoading(false); }
  }, [eventId, incidentFilters]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => { if (needsIncidents) void loadIncidents(); }, [loadIncidents, needsIncidents]);
  const loadOverviewCheckpoints = useCallback(async () => {
    setCheckpointSummaryLoading(true);
    setCheckpointSummaryError('');
    try {
      const response = await api.get(`/api/events/${eventId}/settings/checkpoints`);
      setRouteCheckpoints(response.data.data?.checkpoints || []);
    } catch (requestError) {
      setRouteCheckpoints([]);
      setCheckpointSummaryError(requestError.response?.data?.error?.message || 'No pudimos cargar los checkpoints.');
    } finally { setCheckpointSummaryLoading(false); }
  }, [eventId]);
  useEffect(() => { if (activeView === 'overview') void loadOverviewCheckpoints(); }, [activeView, loadOverviewCheckpoints]);
  const loadRoutes = useCallback(async () => {
    const [routesResult, checkpointsResult] = await Promise.allSettled([
      api.get(`/api/events/${eventId}/operations/routes`),
      api.get(`/api/events/${eventId}/settings/checkpoints`),
    ]);
    if (routesResult.status === 'fulfilled') {
      setRoutes(routesResult.value.data.data?.items || []);
      setRouteError('');
    } else {
      setRoutes([]);
      setRouteError(routesResult.reason?.response?.data?.error?.message || 'No pudimos cargar las rutas.');
    }
    if (checkpointsResult.status === 'fulfilled') setRouteCheckpoints(checkpointsResult.value.data.data?.checkpoints || []);
    else setRouteCheckpoints([]);
  }, [eventId]);
  useEffect(() => { if (needsRoutes) void loadRoutes(); }, [loadRoutes, needsRoutes]);

  useEffect(() => {
    const socket = createEventSocket(eventId);
    const refreshOverview = () => { void loadOverview(false); setStaffRefreshKey((value) => value + 1); };
    const refreshOperational = () => { void loadOverview(false); if (needsIncidents) void loadIncidents(); setTimelineRefreshKey((value) => value + 1); setAlertRefreshKey((value) => value + 1); };
    const onConnect = () => setConnectionState('connected');
    const onDisconnect = () => setConnectionState('disconnected');
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('staff:locations-update', refreshOverview);
    const unsubscribeCheckpointAlerts = subscribeToCheckpointAlerts(socket, {
      eventId,
      onAlert: refreshOperational,
      onEnter: (alert) => toast.success(checkpointEnteredToastMessage(alert), 6500),
    });
    const unsubscribeOperationalUpdates = subscribeToOperationsRealtime(socket, {
      eventId,
      onRefresh: refreshOperational,
      onIncident: (payload) => notifyIncidentUpdate(payload, toast),
      onRoute: () => { if (needsRoutes) void loadRoutes(); },
    });
    const fallback = window.setInterval(refreshOperational, 30000);
    return () => {
      window.clearInterval(fallback);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('staff:locations-update', refreshOverview);
      unsubscribeCheckpointAlerts();
      unsubscribeOperationalUpdates();
      socket.disconnect();
    };
  }, [eventId, loadOverview, loadIncidents, loadRoutes, needsIncidents, needsRoutes, toast]);

  const saveRoute = async (form) => { setRouteLoading(true); setRouteError(''); try { const payload = { name: form.name, description: form.description, checkpointIds: form.ids }; if (routeEditor) await api.patch(`/api/events/${eventId}/operations/routes/${routeEditor.id}`, payload); else await api.post(`/api/events/${eventId}/operations/routes`, payload); setRouteCreatorOpen(false); setRouteEditor(null); await loadRoutes(); } catch (requestError) { setRouteError(requestError.response?.data?.error?.message || 'No pudimos guardar la ruta.'); } finally { setRouteLoading(false); } };
  const commandRoute = async (route, command) => { if (command === 'delete' && !window.confirm(`¿Borrar la ruta “${route.name}”?`)) return; setRouteLoading(true); setRouteError(''); try { if (command === 'delete') await api.delete(`/api/events/${eventId}/operations/routes/${route.id}`); else await api.post(`/api/events/${eventId}/operations/routes/${route.id}/${command}`); await loadRoutes(); } catch (requestError) { setRouteError(requestError.response?.data?.error?.message || 'No pudimos actualizar la ruta.'); } finally { setRouteLoading(false); } };

  useEffect(() => {
    if ((!incidentFormOpen && !incidentDetail) || staffLoaded) return;
    api.get(`/api/events/${eventId}/staff`).then((response) => {
      setStaffList(response.data.data?.staff || []);
      setStaffLoaded(true);
    }).catch(() => setStaffList([]));
  }, [eventId, incidentDetail, incidentFormOpen, staffLoaded]);

  const event = overview?.event ? {
    ...overview.event,
    name: typeof overview.event.name === 'string' && overview.event.name.trim() ? overview.event.name.trim() : 'Evento',
    locationLabel: formatEventLocation(overview.event.location),
  } : null;
  const incidentMapCenter = useMemo(() => {
    const location = overview?.event?.location;
    const latitude = Number(location?.latitude ?? location?.lat);
    const longitude = Number(location?.longitude ?? location?.lng);
    return Number.isFinite(latitude) && Number.isFinite(longitude) ? [latitude, longitude] : DEFAULT_CENTER;
  }, [overview?.event?.location]);
  const staff = overview?.staff || {};
  const alerts = overview?.alerts || {};
  const incidentSummary = overview?.incidents || { open: 0, in_progress: 0, critical: 0 };
  const activity = overview?.recentActivity || [];
  const lastActivity = activity[0]?.occurredAt || activity[0]?.occurred_at;

  const openIncidentDetail = async (incident) => {
    try {
      const response = await api.get(`/api/events/${eventId}/incidents/${incident.id}`);
      setIncidentDetail(response.data.data);
    } catch (requestError) {
      setIncidentError(requestError.response?.data?.error?.message || 'No pudimos cargar el incidente.');
    }
  };

  useEffect(() => {
    const incidentId = new URLSearchParams(location.search).get('incidentId');
    if (activeView !== 'incidents' || !incidentId || incidentDetail?.incident?.id === incidentId) return;
    void openIncidentDetail({ id: incidentId });
  }, [activeView, incidentDetail?.incident?.id, location.search]);

  const createNewIncident = async (form) => {
    setIncidentActionLoading(true);
    setIncidentError('');
    try {
      const { evidence, ...incidentInput } = form;
      const response = await api.post(`/api/events/${eventId}/incidents`, { ...incidentInput, assignedStaffId: form.assignedStaffId || null, latitude: form.latitude || null, longitude: form.longitude || null }, { headers: { 'Idempotency-Key': createIncidentKeyRef.current } });
      const createdIncident = response.data.data?.incident;
      setIncidentFormOpen(false);
      setIncidentTargetStaff(null);
      let evidenceUploadFailed = false;
      if (evidence && createdIncident?.id) {
        const body = new FormData(); body.append('file', evidence);
        try {
          await api.post(`/api/events/${eventId}/incidents/${createdIncident.id}/evidence`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
          setIncidentEvidenceRetry(null);
        } catch {
          evidenceUploadFailed = true;
          setIncidentEvidenceRetry(evidence);
          setIncidentDetail({ incident: createdIncident, history: [] });
        }
      }
      await Promise.all([loadOverview(false), loadIncidents()]);
      if (evidenceUploadFailed) setIncidentError('Incidente reportado, pero no pudimos subir la evidencia.');
    } catch (requestError) {
      setIncidentError(requestError.response?.data?.error?.message || 'No pudimos crear el incidente.');
    } finally { setIncidentActionLoading(false); }
  };

  const updateIncident = async (input) => {
    if (!incidentDetail?.incident) return;
    setIncidentActionLoading(true);
    try {
      const response = await api.patch(`/api/events/${eventId}/incidents/${incidentDetail.incident.id}`, input);
      setIncidentDetail((current) => ({ ...current, incident: response.data.data.incident }));
      await Promise.all([loadOverview(false), loadIncidents()]);
    } catch (requestError) {
      setIncidentError(requestError.response?.data?.error?.message || 'No pudimos actualizar el incidente.');
    } finally { setIncidentActionLoading(false); }
  };

  const openIncidentCreator = useCallback(() => {
    setIncidentError('');
    setStaffLoaded(false);
    setIncidentTargetStaff(null);
    createIncidentKeyRef.current = window.crypto?.randomUUID?.() || `incident-${Date.now()}`;
    setIncidentFormOpen(true);
  }, []);

  const openStaffAlert = useCallback((member) => {
    setIncidentError('');
    setStaffLoaded(false);
    setIncidentTargetStaff(member);
    createIncidentKeyRef.current = window.crypto?.randomUUID?.() || `incident-${Date.now()}`;
    setIncidentFormOpen(true);
  }, []);

  if (activeView === 'checkpoints') return <Navigate to={`${basePath}/map?panel=checkpoints`} replace />;
  if (!validViews.includes(activeView)) return <Navigate to={basePath} replace />;

  const query = new URLSearchParams(location.search);
  const selectedRouteId = query.get('route');

  const renderOverview = () => {
    const activeIncidents = (incidentSummary.open || 0) + (incidentSummary.in_progress || 0);
    const staffWithoutSignal = Math.max(0, (staff.total || 0) - (staff.live || 0));
    return <div className="space-y-5">
      <AttendanceControlMonitor eventId={eventId} />
      <section className="grid overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-3">
        <div className="flex items-center gap-4 px-5 py-5"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-primary/10 text-brand-primary"><ShieldAlert size={25} /></span><div><p className="text-3xl font-black text-text-primary">{activeIncidents}</p><p className="text-sm font-semibold text-text-primary">incidentes abiertos</p><p className="mt-1 text-xs text-text-secondary">{activeIncidents ? 'Requieren seguimiento' : 'Todo bajo control'}</p></div></div>
        <div className="flex items-center gap-4 border-t border-border-subtle px-5 py-5 md:border-l md:border-t-0"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-semantic-error/10 text-danger"><AlertTriangle size={25} /></span><div><p className="text-3xl font-black text-text-primary">{alerts.critical || 0}</p><p className="text-sm font-semibold text-danger">alertas automáticas críticas</p><p className="mt-1 text-xs text-text-secondary">{alerts.critical ? 'Acción requerida' : 'Sin alertas críticas'}</p></div></div>
        <Link to={`${basePath}/staff`} className="flex items-center gap-4 border-t border-border-subtle px-5 py-5 transition hover:bg-surface-hover md:border-l md:border-t-0"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-primary/10 text-brand-primary"><Users size={25} /></span><div className="min-w-0"><p className="text-3xl font-black text-text-primary">{staff.live || 0}/{staff.total || 0}</p><p className="text-sm font-semibold text-text-primary">staff con señal</p><p className="mt-1 text-xs text-text-secondary">{staffWithoutSignal} sin señal</p></div><span className="ml-auto text-text-muted">›</span></Link>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.9fr)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle px-5 py-4"><div><h2 className="flex items-center gap-2 text-lg font-bold text-text-primary"><Activity size={19} className="text-brand-primary" />Actividad reciente</h2><p className="mt-0.5 text-sm text-text-secondary">Eventos en tiempo real del operativo.</p></div><div className="flex rounded-lg border border-border-subtle bg-background p-1">{[['all', 'Todo'], ['operation', 'Operación'], ['checkpoint', 'Checkpoints']].map(([id, label]) => <button key={id} type="button" onClick={() => setActivityFilter(id)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${activityFilter === id ? 'bg-brand-primary/15 text-brand-primary' : 'text-text-secondary hover:bg-surface-hover'}`}>{label}</button>)}</div></div>
            <div className="p-4">{activity.length ? <div className="relative space-y-1 before:absolute before:bottom-7 before:left-7 before:top-7 before:w-px before:bg-brand-primary/40">{activity.filter((item) => activityFilter === 'all' || (activityFilter === 'checkpoint' ? item.category === 'CHECKPOINTS' : item.category !== 'CHECKPOINTS')).slice(0, 3).map((item, index) => { const checkpoint = item.category === 'CHECKPOINTS'; const Icon = checkpoint ? CheckCircle2 : item.category === 'INCIDENTS' ? AlertTriangle : String(item.type).includes('ROUTE') ? RouteIcon : Activity; const timestamp = item.occurredAt || item.occurred_at; return <div key={item.id || `${item.type}-${index}`} className="relative grid grid-cols-[24px_48px_minmax(0,1fr)_auto] items-start gap-3 py-3"><span className={`relative z-10 mt-3 h-3 w-3 rounded-full border-2 ${checkpoint ? 'border-brand-primary bg-brand-primary' : 'border-brand-primary bg-surface'}`} /><span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Icon size={19} /></span><div className="min-w-0"><p className="text-sm font-bold text-text-primary">{item.title || 'Actividad operativa'}</p>{item.message && <p className="mt-1 text-sm text-text-secondary">{item.message}</p>}</div><div className="flex flex-col items-end gap-2"><span className="text-xs text-text-muted">{timestamp ? new Date(timestamp).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '—'}</span><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${checkpoint ? 'bg-blue-500/15 text-blue-300' : 'bg-brand-primary/10 text-brand-primary'}`}>{checkpoint ? 'Checkpoints' : item.category === 'INCIDENTS' ? 'Incidentes' : item.category === 'ALERTS' ? 'Alertas' : 'Operación'}</span></div></div>; })}</div> : <EmptyState icon={Activity} title="Sin actividad todavía" message="Los hechos operativos aparecerán aquí." compact />}</div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm"><div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-4"><div><h2 className="flex items-center gap-2 text-lg font-bold text-text-primary"><CheckCircle2 size={19} className="text-brand-primary" />Checkpoints configurados</h2><p className="mt-0.5 text-sm text-text-secondary">Puntos de control disponibles para este evento.</p></div><Link to={`${basePath}/map?panel=checkpoints`} className="text-sm font-semibold text-brand-primary hover:underline">Ver mapa</Link></div><div className="p-3">{checkpointSummaryLoading ? <p className="px-3 py-5 text-center text-sm text-text-muted">Cargando checkpoints…</p> : checkpointSummaryError ? <p className="px-3 py-5 text-center text-sm text-text-secondary">{checkpointSummaryError}</p> : routeCheckpoints.length ? routeCheckpoints.slice(0, 3).map((checkpoint, index) => <div key={checkpoint.id} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border-subtle px-3 py-3"><p className="text-sm font-bold text-text-primary">CP {index + 1}</p><div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{checkpoint.name}</p><p className="mt-0.5 truncate text-xs text-text-secondary">Radio {checkpoint.radius} m</p></div><Link to={`${basePath}/map?panel=checkpoints&checkpoint=${checkpoint.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"><MapPin size={14} /> <span className="hidden sm:inline">Ver en mapa</span></Link></div>) : <p className="px-3 py-5 text-center text-sm text-text-muted">No hay checkpoints configurados.</p>}</div></section>
        </div>
        <div className="space-y-5"><AttentionRequiredPanel incidents={incidentSummary.recent || []} alerts={alerts.recent || []} count={(incidentSummary.open || 0) + (incidentSummary.in_progress || 0) + (alerts.open || 0)} onOpenIncident={(incidentId) => navigate(`${basePath}/incidents?incidentId=${encodeURIComponent(incidentId)}`)} onOpenAlerts={() => navigate(`${basePath}/alerts`)} /><TeamStatusPanel eventId={eventId} refreshKey={staffRefreshKey} onViewAll={() => navigate(`${basePath}/staff`)} onViewMap={(staffId) => navigate(`${basePath}/map?staff=${staffId}`)} /></div>
      </div>
    </div>;
  };

  const renderVehicleView = () => {
    if (vehicleEntitlement.status === 'loading') return <PageLoader text="Verificando acceso a Vehículos..." />;
    if (vehicleEntitlement.status === 'error') return <section className="mx-auto max-w-xl rounded-2xl border border-semantic-error/30 bg-semantic-error/5 p-6 text-center"><h2 className="font-bold text-text-primary">No pudimos verificar Vehicle Tracking</h2><p className="mt-2 text-sm text-text-secondary">Reintentá la comprobación sin salir de Operación en vivo.</p><Button className="mt-4" variant="secondary" size="compact" onClick={vehicleEntitlement.retry}>Reintentar</Button></section>;
    if (!vehicleEntitlement.allowed) return <section className="mx-auto flex min-h-[320px] max-w-2xl flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Truck size={26} /></span><p className="mt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">Enterprise</p><h2 className="mt-1 text-xl font-bold text-text-primary">Vehículos</h2><p className="mt-3 max-w-md text-sm leading-6 text-text-secondary">Vehicle Tracking permite seguir vehículos operativos mediante teléfonos de staff y GPS en tiempo real.</p><Link to="/settings/billing" className="mt-6"><Button>Ver planes</Button></Link></section>;
    return <VehiclePanel eventId={eventId} />;
  };

  const renderActiveView = () => {
    if (activeView === 'overview') return renderOverview();
    if (activeView === 'map') return <section className="h-[calc(100dvh-108px)] min-h-[520px] overflow-hidden bg-surface"><FeatureGate eventId={eventId} feature={FEATURE_CODES.LIVE_MAP} title="Mapa en vivo" description="Visualizá la operación geográfica del evento." icon={Map} inline><OperationalMapPage embedded incidents={incidents} routes={routes} selectedRouteId={selectedRouteId} onRouteSelect={(route) => navigate(`${basePath}/map?route=${route.id}`)} onCreateRoute={() => { setRouteError(''); setRouteEditor(null); setRouteCreatorOpen(true); }} onAlertStaff={openStaffAlert} onIncidentSelect={openIncidentDetail} /></FeatureGate></section>;
    if (activeView === 'staff') return <OperationsStaffView eventId={eventId} refreshKey={staffRefreshKey} routes={routes} />;
    if (activeView === 'incidents') return <IncidentPanel incidents={incidents} summary={incidentSummary} filters={incidentFilters} onFiltersChange={(change) => setIncidentFilters((current) => ({ ...current, ...change }))} onCreate={openIncidentCreator} onOpen={openIncidentDetail} loading={incidentsLoading} />;
    if (activeView === 'alerts') return <AlertCenter eventId={eventId} summary={alerts} refreshKey={alertRefreshKey} onOpenEntity={(alert) => { if (alert.entityRef?.type === 'incident') openIncidentDetail({ id: alert.entityRef.id }); else if (alert.entityRef?.type === 'vehicle') navigate(alert.vehicleDeviation?.routeId ? `${basePath}/map?focusType=vehicle&focusId=${alert.entityRef.id}&showRoute=${alert.vehicleDeviation.routeId}` : `${basePath}/vehicles?focusId=${alert.entityRef.id}`); }} />;
    if (activeView === 'routes') return <FeatureGate eventId={eventId} feature={FEATURE_CODES.VEHICLE_TRACKING} title="Logística operacional" description="La gestión de rutas, checkpoints y vehículos operativos está disponible con Enterprise." icon={Truck} inline><RoutePanel eventId={eventId} routes={routes} checkpoints={routeCheckpoints} onCreate={() => { setRouteError(''); setRouteEditor(null); setRouteCreatorOpen(true); }} onEdit={(route) => { setRouteError(''); setRouteEditor(route); setRouteCreatorOpen(true); }} onCreateCheckpoint={() => navigate(`${basePath}/map?action=create-checkpoint`)} onSelect={(route) => navigate(`${basePath}/map?route=${route.id}`)} onCommand={commandRoute} onAssignmentsChanged={loadRoutes} /></FeatureGate>;
    if (activeView === 'vehicles') return renderVehicleView();
    return <OperationalTimeline eventId={eventId} refreshKey={timelineRefreshKey} onItemClick={(item) => item.subject?.type === 'incident' && openIncidentDetail({ id: item.subject.id })} />;
  };

  return (
    <div className="relative flex h-[100dvh] overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <LiveOperationsLayout eventId={eventId} event={event} connectionState={connectionState} lastActivityLabel={lastActivity ? formatRelative(lastActivity) : 'Sin actividad'} formatDate={formatDate} refreshing={refreshing} onRefresh={() => loadOverview(false)} immersive={activeView === 'map'}>
          {loading ? <PageLoader text="Cargando operación..." /> : error ? (
            <section className="rounded-2xl border border-semantic-error/30 bg-semantic-error/5 p-6"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 text-danger" size={20} /><div><h2 className="font-bold text-text-primary">No pudimos cargar la operación</h2><p className="mt-1 text-sm text-text-secondary">{error}</p><Button className="mt-4" variant="secondary" size="compact" onClick={() => loadOverview()}>Reintentar</Button></div></div></section>
          ) : renderActiveView()}
          {incidentError && !incidentDetail && <p className="mt-4 text-sm text-danger" role="alert">{incidentError}</p>}
          <IncidentForm open={incidentFormOpen} onClose={() => { setIncidentFormOpen(false); setIncidentTargetStaff(null); }} onSubmit={createNewIncident} staff={staffList} loading={incidentActionLoading} error={incidentError} defaultCenter={incidentMapCenter} targetStaff={incidentTargetStaff} />
          <IncidentDetail detail={incidentDetail} staff={staffList} loading={incidentActionLoading} onClose={() => { setIncidentDetail(null); setIncidentEvidenceRetry(null); }} onUpdate={updateIncident} eventId={eventId} initialFile={incidentEvidenceRetry} onEvidenceChanged={() => setIncidentEvidenceRetry(null)} />
          <RouteCreator open={routeCreatorOpen} route={routeEditor} onClose={() => { setRouteCreatorOpen(false); setRouteEditor(null); }} checkpoints={routeCheckpoints} loading={routeLoading} error={routeError} onSubmit={saveRoute} />
        </LiveOperationsLayout>
      </main>
    </div>
  );
}
