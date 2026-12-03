import {Link} from 'react-router-dom';
export default function PrintDocumentIndex({document}){
 return <article className="rounded-lg border border-border p-4">
  <h3 className="font-semibold">PDF v{document.sequence} · {document.page_count} páginas</h3>
  <p className="mt-1 text-sm text-text-secondary">Generado: {new Date(document.generated_at).toLocaleString('es-AR')}</p>
  <details className="mt-2 text-xs text-text-secondary"><summary className="cursor-pointer hover:text-text-primary">Referencia del archivo</summary><p className="mt-2 break-all">Identificador: {document.id} · Huella: {document.pdf_sha256}</p></details>
  <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border"><th className="p-2">Persona en este PDF</th><th className="p-2">Frente</th><th className="p-2">Reverso</th><th className="p-2">Revisión de la credencial</th></tr></thead><tbody>
   {document.entries.map(entry=><tr key={entry.position} className="border-b border-border">
    <td className="p-2"><strong>{entry.full_name}</strong>{entry.document_number&&<p>DNI: {entry.document_number}</p>}{entry.current_name!==entry.full_name&&<p className="text-text-secondary">Nombre actual: {entry.current_name}</p>}<Link className="text-brand-primary underline" to={`/participants?profileId=${entry.participant_profile_id}`}>Ver persona · carnet {entry.card_number}</Link></td>
    <td className="p-2">{entry.front_page}</td><td className="p-2">{entry.back_page||'Sin reverso'}</td>
    <td className="p-2"><p>{entry.credential_status==='active'?'Credencial activa':'Credencial revocada'}</p><p>{entry.data_current?'Datos sin cambios':'Los datos actuales son diferentes'}</p><p className="mt-1 text-text-secondary">{entry.printed_revision_at?'Impresión confirmada para esta revisión':'Impresión de esta revisión sin confirmar'}</p></td>
   </tr>)}
  </tbody></table></div>
 </article>;
}
