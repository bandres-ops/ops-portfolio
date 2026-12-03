import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import PrintHistoryStatusBadge, { printJobLabel } from './PrintHistoryStatusBadge';

export default function PrintHistoryTable({ data, page, selectedJob, onSelect, onPageChange }) {
  const start = (page - 1) * 25;
  return <section aria-label="Lotes de carnets" className="space-y-4">
    <div className="flex items-center justify-between gap-3 text-sm"><p className="font-medium">{data.total} {data.total === 1 ? 'lote' : 'lotes'}</p><span className="text-text-muted">Más recientes primero</span></div>
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
      <table className="w-full min-w-[650px] text-left text-sm">
        <thead className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted"><tr><th scope="col" className="px-5 py-4">Lote</th><th scope="col" className="px-4 py-4">Personas</th><th scope="col" className="px-4 py-4">Creado</th><th scope="col" className="px-4 py-4">Estado del lote</th><th scope="col" className="px-5 py-4"><span className="sr-only">Acciones</span></th></tr></thead>
        <tbody>{data.items.map((job) => <tr key={job.id} className={`border-b border-border-subtle last:border-0 ${selectedJob === job.id ? 'bg-brand-primary/[.08]' : 'hover:bg-white/[.025]'}`}>
          <td className="px-5 py-5"><div className="flex items-center gap-3"><Layers size={21} className="shrink-0 text-text-muted" aria-hidden="true"/><div><p className="whitespace-nowrap font-semibold">{printJobLabel(job.id)}</p><p className="mt-1 text-xs text-text-secondary">{job.template_name}</p></div></div></td>
          <td className="px-4 py-5 tabular-nums">{job.participant_count}</td>
          <td className="px-4 py-5"><time dateTime={job.created_at} className="whitespace-nowrap">{new Date(job.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}</time><p className="mt-1 text-xs text-text-muted">{new Date(job.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</p></td>
          <td className="px-4 py-5"><PrintHistoryStatusBadge status={job.effective_status}/></td>
          <td className="px-5 py-5 text-right"><button type="button" onClick={() => onSelect(job.id)} aria-label={`Ver detalle de ${printJobLabel(job.id)}`} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-border px-3 text-xs font-semibold transition hover:border-brand-primary/50 hover:text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Ver detalle<ChevronRight size={15} aria-hidden="true"/></button></td>
        </tr>)}</tbody>
      </table>
      {!data.items.length && <p className="px-5 py-14 text-center text-sm text-text-secondary">{data.total ? 'No hay lotes en esta página. Volvé a la anterior.' : 'No hay lotes con estos filtros.'}</p>}
    </div>
    <nav aria-label="Páginas del historial" className="flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary">
      <p>{data.items.length ? `Mostrando ${start + 1}–${start + data.items.length} de ${data.total} lotes` : 'Sin resultados en esta página'}</p>
      <div className="flex items-center gap-2"><button type="button" disabled={page === 1} onClick={() => onPageChange(page - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 disabled:opacity-40"><ChevronLeft size={15} aria-hidden="true"/>Anterior</button><span className="px-2">Página {page}</span><button type="button" disabled={page * 25 >= data.total} onClick={() => onPageChange(page + 1)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 disabled:opacity-40">Siguiente<ChevronRight size={15} aria-hidden="true"/></button></div>
    </nav>
  </section>;
}
