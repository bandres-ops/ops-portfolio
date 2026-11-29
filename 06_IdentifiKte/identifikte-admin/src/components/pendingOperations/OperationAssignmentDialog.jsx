import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Dialog } from '../ui/Dialog';
import { priorities } from './operationLabels';
export default function OperationAssignmentDialog({ item,base,onClose,onSaved }) {
 const [users,setUsers]=useState([]),[assignedTo,setAssignedTo]=useState(item.assignedTo?.id||'');
 const [priority,setPriority]=useState(item.priority),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(() => {
   const controller=new AbortController();
   api.get(`${base}/${item.type}/${item.id}/assignees`,{ signal:controller.signal })
     .then(response => { if(!controller.signal.aborted) setUsers(response.data.data.items); })
     .catch(() => { if(!controller.signal.aborted) setError('No pudimos cargar responsables. Actualizá la bandeja.'); })
     .finally(() => { if(!controller.signal.aborted) setLoading(false); });
   return () => controller.abort();
 },[base,item.id,item.type]);
 const save=async event => {
   event.preventDefault(); setBusy(true); setError('');
   try {
     await api.patch(`${base}/${item.type}/${item.id}`,{ assignedTo:assignedTo||null,priority,version:item.version });
     onSaved(); onClose();
   } catch(failure) { setError(failure.response?.data?.error?.message||'No se pudo guardar. Actualizá la bandeja antes de reintentar.'); }
   finally { setBusy(false); }
 };
 return <Dialog isOpen onClose={()=>{ if(!busy) onClose(); }} title="Seguimiento de la operación" description="Asigná quién hará el seguimiento en esta bandeja. La resolución se registra en el módulo de origen.">
   <form onSubmit={save} className="mt-4 space-y-4">
     <label className="block text-sm">Responsable de seguimiento<select value={assignedTo} onChange={event=>setAssignedTo(event.target.value)} disabled={loading||busy} className="mt-1 w-full rounded border border-border bg-background p-2"><option value="">Sin asignar</option>
       {item.assignedTo&&!users.some(user=>user.id===item.assignedTo.id)&&<option value={item.assignedTo.id} disabled>{item.assignedTo.name} · no disponible</option>}
       {users.map(user=><option key={user.id} value={user.id}>{user.full_name}</option>)}</select></label>
     <label className="block text-sm">Prioridad<select className="mt-1 w-full rounded border border-border bg-background p-2" value={priority} onChange={event=>setPriority(event.target.value)} disabled={busy}>{Object.entries(priorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
     <div className="flex justify-end gap-3"><button type="button" onClick={onClose} disabled={busy}>Cerrar</button><button type="submit" disabled={loading||busy||(!users.length&&Boolean(assignedTo))} className="rounded bg-brand-primary px-4 py-2 text-background">{busy?'Guardando…':'Guardar seguimiento'}</button></div>
   </form>
 </Dialog>;
}
