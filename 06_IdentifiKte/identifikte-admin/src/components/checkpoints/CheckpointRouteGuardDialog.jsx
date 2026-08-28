import { useEffect, useState } from 'react';
import { AlertTriangle, Route as RouteIcon, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

export default function CheckpointRouteGuardDialog({ checkpoint, routes = [], checkpoints = [], busy = false, onClose, onDeleteRoutes, onReplace }) {
  const [replacementByRoute, setReplacementByRoute] = useState({});

  useEffect(() => {
    setReplacementByRoute(Object.fromEntries(routes.map((route) => [route.id, ''])));
  }, [routes]);

  const canReplace = routes.length > 0 && routes.every((route) => replacementByRoute[route.id]);
  const availableFor = (route) => {
    const used = new Set((route.checkpoint_items || route.checkpoints || []).map((item) => String(item.checkpointId || item.id || item.checkpoint_id)));
    return checkpoints.filter((item) => String(item.id) !== String(checkpoint?.id) && !used.has(String(item.id)));
  };

  return <Dialog isOpen={Boolean(checkpoint)} onClose={() => !busy && onClose()} title="Checkpoint usado en una ruta" description={`Antes de borrar “${checkpoint?.name || 'este checkpoint'}”, elegí qué hacer con las rutas que lo utilizan.`} size="wide">
    <div className="space-y-4">
      <div className="flex gap-3 rounded-xl border border-semantic-warning/30 bg-semantic-warning/10 p-4 text-sm text-text-secondary"><AlertTriangle className="mt-0.5 shrink-0 text-semantic-warning" size={18} /><p>El checkpoint no puede desaparecer dejando una ruta incompleta.</p></div>
      <div className="space-y-2">{routes.map((route) => <div key={route.id} className="rounded-xl border border-border-subtle bg-surface p-3"><div className="flex items-center gap-2 text-sm font-semibold text-text-primary"><RouteIcon size={16} className="text-brand-primary" />{route.name}<span className="ml-auto text-xs text-text-muted">{route.status}</span></div><label className="mt-3 block text-xs font-medium uppercase tracking-wider text-text-secondary">Reemplazar por<select value={replacementByRoute[route.id] || ''} onChange={(event) => setReplacementByRoute((current) => ({ ...current, [route.id]: event.target.value }))} disabled={busy} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm normal-case tracking-normal text-text-primary"><option value="">Elegí un nuevo checkpoint</option>{availableFor(route).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>)}</div>
      <div className="flex flex-wrap justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button type="button" variant="danger" onClick={onDeleteRoutes} disabled={busy}><Trash2 size={15} /> Borrar rutas afectadas</Button><Button type="button" onClick={() => onReplace(replacementByRoute)} disabled={busy || !canReplace} isLoading={busy}>Reemplazar checkpoint</Button></div>
    </div>
  </Dialog>;
}
