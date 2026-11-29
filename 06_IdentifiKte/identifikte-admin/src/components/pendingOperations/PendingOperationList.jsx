import { Link } from 'react-router-dom';
import { operationTypes,operationAge,operationStatus,priorities } from './operationLabels';
export default function PendingOperationList({ items,onAssign }) {
 return <ul className="space-y-3">{items.map(item=><li key={item.key} className="rounded-xl border border-border bg-surface p-5">
   <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">{item.title}</h2><span className={['urgent','high'].includes(item.priority)?'text-amber-400':'text-text-secondary'}>Prioridad {priorities[item.priority].toLowerCase()}</span></div>
   <p className="mt-1 text-sm text-text-secondary">{item.organizationName}{item.eventName&&` · ${item.eventName}`} · {operationTypes[item.type]}</p>
   <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-text-secondary">Estado de origen</dt><dd>{operationStatus(item.status)}</dd></div><div><dt className="text-text-secondary">Antigüedad desde el origen</dt><dd title={new Date(item.occurredAt).toLocaleString('es-AR')}>{operationAge(item.ageMinutes)}</dd></div><div><dt className="text-text-secondary">Responsable de seguimiento</dt><dd>{item.assignedTo?.name||'Sin asignar'}{item.assignedTo&&!item.assignedTo.active?' · cuenta inactiva':''}</dd></div></dl>
   {item.attempts>0&&<p className="mt-2 text-sm">Intentos registrados: {item.attempts}</p>}
   {item.nextAttemptAt&&<p className="mt-1 text-sm text-text-secondary">Próximo intento programado: {new Date(item.nextAttemptAt).toLocaleString('es-AR')}</p>}
   <p className="mt-2 break-all text-xs text-text-secondary">Referencia: {item.id}</p>
   <div className="mt-3 flex flex-wrap gap-4 text-sm"><Link to={item.action.href} className="text-brand-primary underline">{item.action.label}</Link>{item.type!=='notification'&&<button onClick={()=>onAssign(item)} className="underline">Asignar responsable / prioridad</button>}</div>
   {item.action.instruction&&<p className="mt-2 text-sm text-text-secondary">{item.action.instruction}</p>}
 </li>)}</ul>;
}
