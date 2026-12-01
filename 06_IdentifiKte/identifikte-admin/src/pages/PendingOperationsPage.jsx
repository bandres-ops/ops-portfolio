import { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from '../components/layout/Sidebar';
import { usePendingOperations } from '../hooks/usePendingOperations';
import PendingOperationList from '../components/pendingOperations/PendingOperationList';
import OperationAssignmentDialog from '../components/pendingOperations/OperationAssignmentDialog';
import { operationTypes,priorities } from '../components/pendingOperations/operationLabels';
export default function PendingOperationsPage() {
 const { user }=useAuth(),global=user?.accessScope==='superadmin';
 const base=global?'/api/superadmin/operations/pending':'/api/organization/operations/pending';
 const [type,setType]=useState(''),[priority,setPriority]=useState(''),[assignee,setAssignee]=useState(''),[page,setPage]=useState(1),[editing,setEditing]=useState(null);
 const filters=useMemo(()=>({ page,limit:25,...(type?{ type }:{}),...(priority?{ priority }:{}),...(assignee?{ assignee }:{}) }),[type,priority,assignee,page]);
 const { data,loading,error,reload }=usePendingOperations(base,filters);
 const filter=(setter)=>event=>{ setter(event.target.value); setPage(1); };
 return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar/><main className="min-w-0 flex-1 p-4 sm:p-8"><div className="mx-auto max-w-6xl space-y-5">
   <header><h1 className="text-2xl font-bold">Operaciones pendientes</h1><p className="mt-2 text-sm text-text-secondary">Incidencias, cobros y reintentos de tus módulos, ordenados por prioridad y antigüedad. Se actualizan cada minuto mientras la pantalla está visible.</p><p className="mt-2 text-sm text-text-secondary">Asignar seguimiento no resuelve ni vuelve a ejecutar la operación. El estado se actualiza desde el módulo de origen.</p></header>
   <section aria-label="Filtros de operaciones" className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-surface p-4">
     <label className="text-sm">Tipo<select aria-label="Tipo" value={type} onChange={filter(setType)} className="mt-1 block rounded border border-border bg-background p-2"><option value="">Todos los tipos</option>{Object.entries(operationTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     <label className="text-sm">Prioridad<select aria-label="Prioridad" value={priority} onChange={filter(setPriority)} className="mt-1 block rounded border border-border bg-background p-2"><option value="">Todas</option>{Object.entries(priorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     <label className="text-sm">Responsable<select aria-label="Responsable" value={assignee} onChange={filter(setAssignee)} className="mt-1 block rounded border border-border bg-background p-2"><option value="">Todos</option><option value="me">Asignadas a mí</option><option value="unassigned">Sin asignar</option></select></label>
     <button onClick={reload} disabled={loading} className="rounded bg-brand-primary px-4 py-2 text-background">Actualizar bandeja</button>
   </section>
   {loading&&<p role="status">Consultando operaciones…</p>}
   {error&&<p role="alert" className="text-red-400">{error} No se pudo comprobar el estado actual.</p>}
   {data&&<><p className="text-sm text-text-secondary">{data.total} pendientes con estos filtros · Revisado: {new Date(data.checkedAt).toLocaleString('es-AR')}</p>
     {!data.items.length&&<p>{data.total?'No hay operaciones en esta página. Volvé a la anterior.':'No hay operaciones pendientes con estos filtros.'}</p>}
     <PendingOperationList items={data.items} onAssign={setEditing}/>
     <nav aria-label="Páginas de operaciones" className="flex gap-4"><button disabled={page===1} onClick={()=>setPage(value=>value-1)}>Anterior</button><span>Página {page}</span><button disabled={page*25>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></nav>
   </>}
   {editing&&<OperationAssignmentDialog key={editing.key} item={editing} base={base} onClose={()=>setEditing(null)} onSaved={reload}/>}
 </div></main></div>;
}
