import {useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {Sidebar} from '../components/layout/Sidebar';
import {useIdentityReview} from '../hooks/useIdentityReview';
import IdentityReviewGroup from '../components/identity/IdentityReviewGroup';
import IdentityReviewDialog from '../components/identity/IdentityReviewDialog';
export default function IdentityReviewPage(){
 const [page,setPage]=useState(1),[kind,setKind]=useState(''),[includeReviewed,setIncludeReviewed]=useState(false),[selection,setSelection]=useState(null);
 const filters=useMemo(()=>({page,includeReviewed:String(includeReviewed),...(kind?{kind}:{})}),[page,kind,includeReviewed]);
 const {data,error,loading,reload}=useIdentityReview(filters);
 return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar/><main className="min-w-0 flex-1 p-4 sm:p-8"><div className="mx-auto max-w-5xl space-y-5">
  <header><Link to="/participants" className="text-sm text-brand-primary underline">Volver a participantes</Link><h1 className="mt-3 text-2xl font-bold">Revisión de identidad</h1><p className="mt-2 text-sm text-text-secondary">Compará DNI de inscripciones vinculadas y posibles duplicados. El correo y el nombre compartidos no prueban identidad.</p></header>
  <section className="flex flex-wrap items-end gap-4 rounded-xl border border-border p-4">
   <label className="text-sm">Casos<select aria-label="Casos" value={kind} onChange={event=>{setKind(event.target.value);setPage(1);}} className="mt-1 block rounded border border-border bg-background p-2"><option value="">Todos</option><option value="document_conflict">Conflictos de DNI</option><option value="possible_duplicate">Posibles duplicados</option></select></label>
   <label className="flex gap-2 text-sm"><input type="checkbox" checked={includeReviewed} onChange={event=>{setIncludeReviewed(event.target.checked);setPage(1);}}/>Incluir revisados como personas distintas</label>
   <button onClick={reload} disabled={loading} className="rounded bg-brand-primary px-4 py-2 text-background">Actualizar revisión</button>
  </section>
  {loading&&<p role="status">Comparando documentos…</p>}{error&&<p role="alert" className="text-red-400">{error}</p>}
  {data&&<><p className="text-sm text-text-secondary">{data.total} casos con estos filtros · {data.reviewedCount} revisados como personas distintas.</p>
   {data.partial&&<p role="alert" className="text-amber-400">Revisión parcial: se alcanzó el límite de 10.000 perfiles o inscripciones. No se puede concluir que el resto esté libre de conflictos ni descartar duplicados desde esta revisión.</p>}
   {!data.items.length&&<p>{data.total?'No hay casos en esta página. Volvé a la anterior.':data.partial?'No se detectaron casos en los datos revisados; la revisión está incompleta.':'No se detectaron casos pendientes con estos filtros.'}</p>}
   {data.items.map(group=><IdentityReviewGroup key={group.id} group={group} onReview={setSelection}/>)}
   <nav aria-label="Páginas de identidad" className="flex gap-4"><button disabled={page===1} onClick={()=>setPage(value=>value-1)}>Anterior</button><span>Página {page}</span><button disabled={page*25>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></nav>
  </>}
  {selection&&<IdentityReviewDialog selection={selection} onClose={()=>setSelection(null)} onSaved={reload}/>}
 </div></main></div>;
}
