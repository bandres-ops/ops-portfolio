import {Link} from 'react-router-dom';
export default function IdentityReviewGroup({group,onReview}){
 const conflict=group.kind==='document_conflict';
 return <section className="rounded-xl border border-border bg-surface p-5">
  <h2 className="font-semibold">{conflict?'DNI distintos en un mismo perfil':'Posible duplicado por documento'}</h2>
  <p className="mt-2 text-sm text-text-secondary">{conflict?'La emisión y la impresión quedan bloqueadas para este perfil. Corregí los datos de origen o revisá la vinculación protegida desde la inscripción.':'Compartir un documento es una señal para revisar, no una prueba de que sean la misma persona. No se fusionará ningún perfil automáticamente.'}</p>
  {group.reviewedAt&&<p className="mt-2 text-sm text-brand-primary">Revisado como personas distintas · {new Date(group.reviewedAt).toLocaleString('es-AR')}</p>}
  <ul className="mt-4 space-y-3">{group.entities.map(entity=><li key={entity.id} className="rounded border border-border p-3">
   <div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium">{entity.name}</h3>{entity.profileId&&<Link to={`/participants?profileId=${entity.profileId}`} className="text-sm text-brand-primary underline">Ver perfil y datos del carnet</Link>}</div>
   {entity.cardDocument&&<p className="mt-1 text-sm">DNI guardado para el carnet: {entity.cardDocument}</p>}
   <ul className="mt-2 space-y-2 text-sm">{entity.registrations.map(registration=><li key={registration.id} className="rounded bg-background p-2">
    <p>{registration.name} · DNI: {registration.document||'Sin documento'} · {registration.eventName}</p>
    <div className="mt-1 flex flex-wrap gap-3"><Link to={`/event/${registration.eventId}`} className="text-brand-primary underline">Revisar inscripción / vinculación</Link><button className="underline" onClick={()=>onReview({registration})}>Corregir DNI</button></div>
   </li>)}</ul>
   {entity.registrationCount>entity.registrations.length&&<p className="mt-2 text-sm text-amber-400">Se muestran las primeras {entity.registrations.length} de {entity.registrationCount} inscripciones.</p>}
  </li>)}</ul>
  {group.truncated&&<p className="mt-3 text-sm text-amber-400">Este caso tiene más datos de los que se muestran. Revisá los perfiles completos; no se permite descartarlo desde esta vista parcial.</p>}
  {!conflict&&!group.reviewedAt&&<button disabled={!group.canConfirmDistinct} onClick={()=>onReview({group})} className="mt-4 rounded border border-border px-3 py-2 text-sm disabled:opacity-40">Revisé el caso: son personas distintas</button>}
 </section>;
}
