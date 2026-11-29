import {useCallback,useEffect,useRef,useState} from 'react';
import api from '../../services/api';
import CardAuditValuesDialog from './CardAuditValuesDialog';
import {cardAuditLabels,cardAuditRoles} from './cardAuditLabels';
export default function ParticipantCardAuditHistory({profileId,revision}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[page,setPage]=useState(1),[loading,setLoading]=useState(false),[error,setError]=useState(''),[entry,setEntry]=useState(null);
 const generation=useRef(0),request=useRef(null);
 const stop=useCallback(()=>{generation.current++;request.current?.abort();},[]);
 const load=useCallback(async()=>{
  const current=++generation.current;request.current?.abort();const controller=new AbortController();request.current=controller;
  setLoading(true);setError('');setData(null);
  try{const response=await api.get(`/api/organization/participants/${profileId}/card-data-history`,{params:{page},signal:controller.signal});if(current===generation.current)setData(response.data.data);}
  catch(failure){if(current===generation.current&&!controller.signal.aborted)setError(failure.response?.data?.error?.message||'No pudimos cargar el historial de correcciones.');}
  finally{if(current===generation.current)setLoading(false);}
 },[profileId,page]);
 useEffect(()=>{setEntry(null);if(open)void load();else{stop();setData(null);}return stop;},[open,load,stop,revision]);
 return <details className="mb-4 rounded-xl border border-border p-3" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary className="cursor-pointer text-sm font-semibold">Historial de correcciones del carnet</summary>
  <p className="mt-2 text-xs text-text-secondary">Los valores personales permanecen protegidos. Las correcciones antiguas pueden conservar solo los nombres de los campos.</p>
  {loading&&<p role="status" className="mt-3 text-sm">Cargando correcciones…</p>}{error&&<p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
  {data&&<><p className="mt-3 text-sm">{data.total} correcciones registradas</p>{!data.items.length&&<p className="mt-2 text-sm">No hay correcciones en esta página.</p>}
   <ul className="mt-3 space-y-3">{data.items.map(item=><li key={item.id} className="rounded border border-border p-3 text-sm"><p className="font-semibold">{item.actor_name||'Administrador no disponible'}</p><p className="text-text-secondary">{new Date(item.occurred_at).toLocaleString('es-AR')} · {cardAuditRoles[item.actor_role]||'Administrador'}</p><p className="mt-1">{item.fields.map(field=>cardAuditLabels[field]).join(', ')||'Campos no detallados'}</p>{item.values_available?<button onClick={()=>setEntry(item)} className="mt-2 text-brand-primary underline">Ver detalle protegido</button>:<p className="mt-2 text-xs text-text-secondary">Este registro antiguo no conserva valores anteriores y nuevos.</p>}</li>)}</ul>
   <nav aria-label="Páginas de correcciones" className="mt-3 flex gap-3 text-sm"><button disabled={page===1||loading} onClick={()=>setPage(value=>value-1)}>Anterior</button><span>Página {page}</span><button disabled={page*20>=data.total||loading} onClick={()=>setPage(value=>value+1)}>Siguiente</button><button disabled={loading} onClick={load}>Actualizar</button></nav>
  </>}
  {entry&&<CardAuditValuesDialog key={entry.id} profileId={profileId} entry={entry} onClose={()=>setEntry(null)}/>}
 </details>;
}
