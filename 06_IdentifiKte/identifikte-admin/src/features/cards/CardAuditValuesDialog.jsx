import {useEffect,useRef,useState} from 'react';
import {Dialog} from '../../components/ui/Dialog';
import api from '../../services/api';
import {cardAuditLabels,cardAuditSources,cardAuditPurposes} from './cardAuditLabels';
const displayValue=(field,value)=>value|| (field==='credential_role'?'Sin rol específico; se usa el predeterminado':'Vacío');
export default function CardAuditValuesDialog({profileId,entry,onClose}){
 const [purpose,setPurpose]=useState('verify_correction'),[changes,setChanges]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const reveal=async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setBusy(true);setError('');setChanges(null);
  try{
   const response=await api.post(`/api/organization/participants/${profileId}/card-data-history/${entry.id}/reveal`,{purpose},{signal:controller.signal});
   if(!controller.signal.aborted)setChanges(response.data.data.changes);
  }catch(failure){if(!controller.signal.aborted)setError(failure.response?.data?.error?.message||'No se pudo consultar el detalle protegido.');}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 return <Dialog isOpen onClose={onClose} title="Detalle protegido de la corrección" description="Puede incluir DNI y datos de contacto de emergencia. Esta consulta quedará registrada. Al cerrar se ocultan los valores.">
  <p className="text-sm text-text-secondary">{entry.actor_name||'Administrador'} · {new Date(entry.occurred_at).toLocaleString('es-AR')}</p>
  {!changes&&<><label className="mt-4 block text-sm">Motivo de consulta<select value={purpose} onChange={event=>setPurpose(event.target.value)} disabled={busy} className="mt-1 w-full rounded border border-border bg-background p-2">{Object.entries(cardAuditPurposes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><button disabled={busy} onClick={reveal} className="mt-4 rounded bg-brand-primary px-4 py-2 text-background">{busy?'Consultando…':'Consultar valores anteriores y nuevos'}</button></>}
  {error&&<p role="alert" className="mt-3 text-red-400">{error}</p>}
  {changes&&<div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Campo</th><th className="p-2">Antes</th><th className="p-2">Después</th></tr></thead><tbody>{changes.map(change=><tr key={change.field} className="border-t border-border"><th className="p-2">{cardAuditLabels[change.field]}</th>{['before','after'].map(side=><td key={side} className="whitespace-pre-wrap break-words p-2"><p>{displayValue(change.field,change[side].value)}</p><p className="mt-1 text-xs text-text-secondary">{cardAuditSources[change[side].source]}</p></td>)}</tr>)}</tbody></table></div>}
 </Dialog>;
}
