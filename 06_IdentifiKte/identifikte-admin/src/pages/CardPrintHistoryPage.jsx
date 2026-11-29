import {useMemo,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {Sidebar} from '../components/layout/Sidebar';
import {useCardPrintHistory} from '../hooks/useCardPrintHistory';
import {printHistoryStatus,validPrintJobId} from '../features/cards/printHistoryLinks';
import CardPrintHistoryDetail from '../components/cards/CardPrintHistoryDetail';
export default function CardPrintHistoryPage(){
 const [searchParams,setSearchParams]=useSearchParams();
 const profileId=validPrintJobId(searchParams.get('personId'))?searchParams.get('personId'):null;
 const [search,setSearch]=useState(''),[status,setStatus]=useState(''),[page,setPage]=useState(1),[selectedJob,setSelectedJob]=useState(null);
 const params=useMemo(()=>({search,page,...(status?{status}:{}),...(profileId?{profileId}:{})}),[search,status,page,profileId]);
 const {data,error,loading,reload}=useCardPrintHistory('/api/organization/card-print-history',params);
 return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar/><main className="min-w-0 flex-1 p-4 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
  <header><Link to="/participants" className="text-sm text-brand-primary underline">Volver a participantes</Link><h1 className="mt-3 text-2xl font-bold">Historial de lotes de carnets</h1><p className="mt-2 text-sm text-text-secondary">Buscá una persona o un lote y localizá las páginas en cada PDF indexado. Los índices se conservan aunque venza el material temporal.</p></header>
  <section className="flex flex-wrap items-end gap-4 rounded-xl border border-border p-4">
   <label className="min-w-56 flex-1 text-sm">Buscar persona, correo actual, DNI, carnet o lote<input value={search} maxLength={160} onChange={event=>{setSearch(event.target.value);setPage(1);}} className="mt-1 w-full rounded border border-border bg-background p-2"/></label>
   <label className="text-sm">Estado del lote<select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}} className="mt-1 block rounded border border-border bg-background p-2"><option value="">Todos</option>{Object.entries(printHistoryStatus).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <button onClick={reload} disabled={loading} className="rounded bg-brand-primary px-4 py-2 text-background">Actualizar historial</button>
  </section>
  {profileId&&<p className="text-sm">Mostrando los lotes de la persona seleccionada. <Link className="text-brand-primary underline" to={'/participants?profileId='+profileId}>Volver a su perfil</Link> · <button onClick={()=>{setSearchParams({});setPage(1);setSearch('');}} className="underline">Ver todas las personas</button></p>}
  {loading&&<p role="status">Buscando lotes…</p>}{error&&<p role="alert" className="text-red-400">{error}</p>}
  {data&&<><p className="text-sm text-text-secondary">{data.total} lotes con estos filtros</p>
   {!data.items.length&&<p>{data.total?'No hay lotes en esta página. Volvé a la anterior.':'No hay lotes con estos filtros.'}</p>}
   <ul className="grid gap-3 md:grid-cols-2">{data.items.map(job=><li key={job.id} className="rounded-xl border border-border bg-surface p-4"><h2 className="font-semibold">{job.template_name}</h2><p className="mt-1 text-sm">{printHistoryStatus[job.effective_status]} · {job.participant_count} personas · {job.document_count} PDF indexados</p><p className="mt-1 text-sm text-text-secondary">{new Date(job.created_at).toLocaleString('es-AR')} · {job.actor_name}</p><p className="mt-2 break-all text-xs text-text-secondary">{job.id}</p><button onClick={()=>setSelectedJob(job.id)} className="mt-3 text-sm text-brand-primary underline">Ver personas y páginas del lote</button></li>)}</ul>
   <nav aria-label="Páginas del historial" className="flex gap-4"><button disabled={page===1} onClick={()=>setPage(value=>value-1)}>Anterior</button><span>Página {page}</span><button disabled={page*25>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></nav>
  </>}
  {selectedJob&&<CardPrintHistoryDetail key={selectedJob} jobId={selectedJob} onChanged={reload} onClose={()=>setSelectedJob(null)}/>}
 </div></main></div>;
}
