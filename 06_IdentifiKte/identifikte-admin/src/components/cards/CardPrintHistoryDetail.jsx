import {useMemo,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import api from '../../services/api';
import {useCardPrintHistory} from '../../hooks/useCardPrintHistory';
import {printHistoryStatus,printItemStatus,printPdfFilename} from '../../features/cards/printHistoryLinks';
import {cardStatusLabel} from '../../utils/cardStatusLabels';
import PrintDocumentIndex from './PrintDocumentIndex';
export default function CardPrintHistoryDetail({jobId,onChanged,onClose}){
 const [documentPage,setDocumentPage]=useState(1),[selected,setSelected]=useState([]),[busy,setBusy]=useState(false),[downloadError,setDownloadError]=useState('');
 const params=useMemo(()=>({documentPage}),[documentPage]);
 const {data,error,loading,reload}=useCardPrintHistory('/api/organization/card-print-history/'+jobId,params);
 const navigate=useNavigate();
 const toggle=id=>setSelected(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
 const download=async()=>{
  setBusy(true);setDownloadError('');
  try{
   const response=await api.get('/api/organization/card-print-jobs/'+jobId+'/download',{responseType:'blob'});
   const url=URL.createObjectURL(response.data),link=document.createElement('a');link.href=url;link.download=printPdfFilename(jobId,response.headers);link.click();URL.revokeObjectURL(url);
   await reload();onChanged();
  }catch(failure){
   let body=failure.response?.data;if(body instanceof Blob){try{body=JSON.parse(await body.text());}catch{body=null;}}
   setDownloadError(body?.error?.message||'No se pudo descargar. El servidor conserva los controles de identidad y vigencia.');
  }finally{setBusy(false);}
 };
 return <section aria-label="Detalle del lote" className="space-y-4 rounded-xl border border-border bg-surface p-5">
  <div className="flex justify-between gap-3"><h2 className="text-xl font-semibold">Detalle del lote</h2><button onClick={onClose} disabled={busy}>Cerrar detalle</button></div>
  {loading&&<p role="status">Consultando lote…</p>}{error&&<p role="alert" className="text-red-400">{error}</p>}
  {downloadError&&<p role="alert" className="text-red-400">{downloadError}</p>}
  {data&&<>
   <p className="break-all text-sm">Lote: {data.job.id}</p><p>{data.job.template_name} · {printHistoryStatus[data.job.effective_status]}</p>
   <p className="text-sm text-text-secondary">Creado por {data.job.actor_name} · {new Date(data.job.created_at).toLocaleString('es-AR')} · {Number(data.job.width_mm)} × {Number(data.job.height_mm)} mm</p>
   <div className="flex flex-wrap gap-3 text-sm"><Link className="rounded border border-border px-3 py-2" to={`/participants?printJobId=${jobId}`}>Abrir el lote existente</Link>
    <button disabled={busy||!data.job.material_available} onClick={download} className="rounded bg-brand-primary px-3 py-2 text-background">Descargar PDF actual del lote</button></div>
   <p className="text-sm text-text-secondary">Una nueva descarga usa los datos actuales y crea un índice nuevo. Para imprimir el archivo anterior, usá el PDF que guardaste. El vencimiento del material temporal no elimina este historial ni vence el carnet.</p>
   <h3 className="font-semibold">Personas del lote · datos actuales</h3>
   <p className="text-sm text-text-secondary">Elegí únicamente las personas afectadas. Continuar abre la selección en Participantes; la emisión o el reemplazo requieren sus confirmaciones habituales.</p>
   <ul className="space-y-2">{data.participants.map(item=><li key={item.item_id} className="rounded border border-border p-3 text-sm"><label className="flex gap-2"><input type="checkbox" checked={selected.includes(item.participant_profile_id)} onChange={()=>toggle(item.participant_profile_id)}/>{item.full_name}{item.card_number&&' · carnet '+String(item.card_number).padStart(6,'0')}</label><p className="mt-1 text-text-secondary">Preparación: {printItemStatus[item.status]||'Requiere revisión'} · Carnet actual: {item.operational_status?cardStatusLabel(item.operational_status):'Sin carnet'}</p><p className="text-text-secondary">Entrega actual: {item.operational_status==='DELIVERED'?'Confirmada':'Sin confirmar'}</p><Link to={`/participants?profileId=${item.participant_profile_id}`} className="text-brand-primary underline">Ver datos de esta persona</Link></li>)}</ul>
   <button disabled={!selected.length||busy} onClick={()=>navigate('/participants?profileIds='+selected.join(','))} className="rounded border border-brand-primary px-3 py-2 text-sm text-brand-primary">Continuar con {selected.length} personas seleccionadas</button>
   <h3 className="font-semibold">Índices conservados de los PDF</h3>
   <p className="text-sm text-text-secondary">Las páginas comienzan en 1 y se refieren al PDF indicado. Generar o descargar no confirma impresión. La confirmación de impresión corresponde a una credencial y revisión de datos, no identifica un archivo concreto.</p>
   {!data.documents.length&&<p className="rounded border border-amber-400 p-3 text-sm">{data.job.document_count?'No hay índices en esta página.':'Este lote no tiene un índice de páginas conservado. Para los PDF antiguos no se pueden confirmar las páginas a partir de la selección original.'}</p>}
   {data.documents.map(document=><PrintDocumentIndex key={document.id} document={document}/>)}
   <nav aria-label="Páginas de versiones PDF" className="flex gap-4 text-sm"><button disabled={documentPage===1} onClick={()=>setDocumentPage(value=>value-1)}>Versiones anteriores de la lista</button><span>Página {documentPage}</span><button disabled={documentPage*10>=data.job.document_count} onClick={()=>setDocumentPage(value=>value+1)}>Más versiones</button></nav>
  </>}
 </section>;
}
