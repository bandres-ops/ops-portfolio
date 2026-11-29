import {useState} from 'react';
import {Dialog} from '../ui/Dialog';
import api from '../../services/api';
export default function IdentityReviewDialog({selection,onClose,onSaved}){
 const [document,setDocument]=useState(selection.registration?.document||''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const correction=Boolean(selection.registration);
 const save=async event=>{
  event.preventDefault();setBusy(true);setError('');
  try{
   if(correction) await api.patch(`/api/organization/identity-review/registrations/${selection.registration.id}/document`,{document,expectedDocument:selection.registration.document,reason});
   else await api.post('/api/organization/identity-review/distinct-people',{evidenceHash:selection.group.evidenceHash,reason});
   onSaved();onClose();
  }catch(failure){setError(failure.response?.data?.error?.message||'No se pudo guardar la revisión. Actualizá los datos antes de reintentar.');}
  finally{setBusy(false);}
 };
 return <Dialog isOpen onClose={()=>{if(!busy)onClose();}} title={correction?'Corregir DNI de la inscripción':'Confirmar personas distintas'}>
  <form onSubmit={save} className="space-y-4">
   <p className="text-sm text-text-secondary">{correction?'Corregí únicamente un error de carga de esta persona. El valor anterior quedará en el historial. Esto no cambia el perfil vinculado ni el QR.':'Revisá todas las personas y sus inscripciones. Esta decisión no fusiona perfiles ni modifica documentos; si cambian los datos, el caso volverá a revisarse.'}</p>
   {correction&&<><p className="font-semibold">{selection.registration.name} · {selection.registration.eventName}</p><label className="block text-sm">DNI correcto<input required maxLength={40} value={document} onChange={event=>setDocument(event.target.value)} className="mt-1 w-full rounded border border-border bg-background p-2"/></label></>}
   <label className="block text-sm">Motivo de la revisión<textarea required minLength={10} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} className="mt-1 w-full rounded border border-border bg-background p-2"/></label>
   <label className="flex gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Verifiqué la documentación y confirmo esta corrección o revisión.</label>
   {error&&<p role="alert" className="text-red-400">{error}</p>}
   <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button disabled={busy||!confirmed||reason.trim().length<10} className="rounded bg-brand-primary px-4 py-2 text-background">{busy?'Guardando…':'Confirmar revisión'}</button></div>
  </form>
 </Dialog>;
}
