import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Edit3, Flag, MapPin, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import CheckpointRouteGuardDialog from '../components/checkpoints/CheckpointRouteGuardDialog';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import PageErrorBanner from '../components/PageErrorBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { PageLoader } from '../components/ui/PageLoader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import api from '../services/api';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { hasPermission } from '../utils/access';

const emptyForm = { id: '', name: '', description: '', lat: '', lng: '', radius: '50' };

export function CheckpointsContent({ eventId, embedded = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const canUpdate = hasPermission(user?.permissions, 'location.update');
  const [checkpoints, setCheckpoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [routeGuard, setRouteGuard] = useState(null);
  const [routeBusy, setRouteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/settings/checkpoints`);
      setCheckpoints(response.data?.data?.checkpoints || []);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos cargar los checkpoints.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  const save = async (next) => {
    setSaving(true);
    try {
      const response = await api.patch(`/api/events/${eventId}/settings/checkpoints`, { checkpoints: next });
      setCheckpoints(response.data?.data?.checkpoints || next);
      setEditor(null);
      toast.success('Checkpoint guardado correctamente.');
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos guardar el checkpoint.');
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!editor || !canUpdate) return;
    const lat = Number(editor.lat);
    const lng = Number(editor.lng);
    const radius = Number(editor.radius);
    if (!editor.name.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(radius) || radius <= 0) {
      setError('Completá nombre, coordenadas válidas y un radio mayor a cero.');
      return;
    }
    const normalized = { ...editor, name: editor.name.trim(), description: editor.description.trim(), lat, lng, radius };
    const next = editor.id ? checkpoints.map((checkpoint) => checkpoint.id === editor.id ? normalized : checkpoint) : [...checkpoints, { ...normalized, id: crypto.randomUUID() }];
    await save(next);
  };

  const remove = async (id) => {
    if (!canUpdate) return;
    if (!(await confirm({
      title: 'Eliminar checkpoint',
      description: '¿Eliminar este checkpoint?',
      confirmLabel: 'Eliminar',
      confirmVariant: 'destructive',
    }))) return;
    try {
      const response = await api.get(`/api/events/${eventId}/operations/routes`);
      const routes = response.data?.data?.items || [];
      const linked = routes.filter((route) => (route.checkpoint_items || route.checkpoints || []).some((item) => String(item.checkpointId || item.id || item.checkpoint_id) === String(id)));
      if (linked.length) {
        setRouteGuard({ checkpoint: checkpoints.find((checkpoint) => String(checkpoint.id) === String(id)), routes: linked });
        return;
      }
      await save(checkpoints.filter((checkpoint) => checkpoint.id !== id));
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos comprobar las rutas asociadas.');
    }
  };

  const deleteRoutesAndCheckpoint = async () => {
    setRouteBusy(true);
    try {
      await Promise.all(routeGuard.routes.map((route) => api.delete(`/api/events/${eventId}/operations/routes/${route.id}`)));
      setRouteGuard(null);
      await save(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos borrar las rutas afectadas.');
    } finally { setRouteBusy(false); }
  };

  const replaceCheckpointAndDelete = async (replacementByRoute) => {
    setRouteBusy(true);
    try {
      await Promise.all(routeGuard.routes.map((route) => {
        const currentIds = (route.checkpoint_items || route.checkpoints || []).map((item) => String(item.checkpointId || item.id || item.checkpoint_id));
        const checkpointIds = currentIds.map((checkpointId) => checkpointId === String(routeGuard.checkpoint.id) ? replacementByRoute[route.id] : checkpointId);
        return api.patch(`/api/events/${eventId}/operations/routes/${route.id}`, { checkpointIds });
      }));
      setRouteGuard(null);
      await save(checkpoints.filter((checkpoint) => checkpoint.id !== routeGuard.checkpoint.id));
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos reemplazar el checkpoint en las rutas.');
    } finally { setRouteBusy(false); }
  };

  return <div className={embedded ? '' : 'flex h-screen bg-background relative page-transition-enter overflow-hidden'}>{!embedded && <Sidebar eventId={eventId} />}<main className={embedded ? '' : 'flex-1 min-w-0 overflow-y-auto p-5 md:p-8 relative z-10 custom-scrollbar'}>
    <PageHeader badge="PRO" title="Checkpoints" subtitle="Administrá los puntos de control geográficos de este evento." actions={canUpdate ? <Button variant="primary" onClick={() => setEditor({ ...emptyForm })} leftIcon={<Plus size={16} />}>Nuevo checkpoint</Button> : null} />
    <PageErrorBanner message={error} onRetry={() => void load()} className="mb-6" />
    {loading ? <div className="flex min-h-64 items-center justify-center"><PageLoader text="Cargando checkpoints..." /></div> : checkpoints.length === 0 ? <EmptyState icon={Flag} title="Sin checkpoints" message={canUpdate ? 'Creá el primer punto de control para este evento.' : 'Este evento todavía no tiene checkpoints configurados.'} compact /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{checkpoints.map((checkpoint) => <article key={checkpoint.id} className="rounded-xl border border-border bg-surface p-5"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><div className="rounded-lg bg-brand-primary/10 p-2 text-brand-primary"><Flag size={18} /></div><div className="min-w-0"><h2 className="truncate font-semibold text-text-primary">{checkpoint.name}</h2><p className="mt-1 text-sm text-text-secondary">{checkpoint.description || 'Sin descripción'}</p></div></div>{canUpdate && <div className="flex shrink-0 gap-1"><button type="button" aria-label={`Editar ${checkpoint.name}`} className="rounded-lg p-2 text-text-muted hover:bg-surface-hover hover:text-text-primary" onClick={() => setEditor({ ...checkpoint, lat: String(checkpoint.lat), lng: String(checkpoint.lng), radius: String(checkpoint.radius) })}><Edit3 size={16} /></button><button type="button" aria-label={`Eliminar ${checkpoint.name}`} className="rounded-lg p-2 text-text-muted hover:bg-semantic-error/10 hover:text-danger" onClick={() => void remove(checkpoint.id)}><Trash2 size={16} /></button></div>}</div><div className="mt-5 flex items-center gap-2 border-t border-border-subtle pt-4 text-xs text-text-secondary"><MapPin size={14} className="text-brand-primary" /><span>{checkpoint.lat}, {checkpoint.lng}</span><span className="ml-auto font-semibold">Radio {checkpoint.radius} m</span></div></article>)}</div>}
    <Dialog isOpen={Boolean(editor)} onClose={() => !saving && setEditor(null)} title={editor?.id ? 'Editar checkpoint' : 'Nuevo checkpoint'} description="Usá las coordenadas y el radio que ya soporta la configuración del evento.">
      <form onSubmit={submit} className="space-y-4"><Input label="Nombre" required value={editor?.name || ''} onChange={(event) => setEditor((current) => ({ ...current, name: event.target.value }))} /><label className="block text-sm text-text-secondary">Descripción<textarea className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary" value={editor?.description || ''} onChange={(event) => setEditor((current) => ({ ...current, description: event.target.value }))} /></label><div className="grid gap-4 sm:grid-cols-3"><Input label="Latitud" type="number" step="any" required value={editor?.lat || ''} onChange={(event) => setEditor((current) => ({ ...current, lat: event.target.value }))} /><Input label="Longitud" type="number" step="any" required value={editor?.lng || ''} onChange={(event) => setEditor((current) => ({ ...current, lng: event.target.value }))} /><Input label="Radio (m)" type="number" min="1" step="1" required value={editor?.radius || ''} onChange={(event) => setEditor((current) => ({ ...current, radius: event.target.value }))} /></div><div className="flex justify-end gap-3 pt-2"><Button type="button" variant="ghost" onClick={() => setEditor(null)}>Cancelar</Button><Button type="submit" variant="primary" isLoading={saving}>Guardar</Button></div></form>
    </Dialog>
    <CheckpointRouteGuardDialog checkpoint={routeGuard?.checkpoint} routes={routeGuard?.routes || []} checkpoints={checkpoints} busy={routeBusy || saving} onClose={() => setRouteGuard(null)} onDeleteRoutes={deleteRoutesAndCheckpoint} onReplace={replaceCheckpointAndDelete} />
  </main></div>;
}

export default function CheckpointsPage() {
  const { eventId } = useParams();
  return <FeatureGate eventId={eventId} feature={FEATURE_CODES.CHECKPOINTS} title="Checkpoints" description="Definí puntos de control geográficos para supervisar la operación de tu evento." icon={Flag}><CheckpointsContent eventId={eventId} /></FeatureGate>;
}
