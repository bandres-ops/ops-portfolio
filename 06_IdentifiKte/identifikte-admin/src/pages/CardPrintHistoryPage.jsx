import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Info, RefreshCw, Search } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { useCardPrintHistory } from '../hooks/useCardPrintHistory';
import { printHistoryStatus, validPrintJobId } from '../features/cards/printHistoryLinks';
import CardPrintHistoryDetail from '../components/cards/CardPrintHistoryDetail';
import PrintHistoryTable from '../components/cards/PrintHistoryTable';

export default function CardPrintHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const profileId = validPrintJobId(searchParams.get('personId')) ? searchParams.get('personId') : null;
  const [search, setSearch] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(1), [selectedJob, setSelectedJob] = useState(null);
  const params = useMemo(() => ({ search, page, ...(status ? { status } : {}), ...(profileId ? { profileId } : {}) }), [search, status, page, profileId]);
  const { data, error, loading, reload } = useCardPrintHistory('/api/organization/card-print-history', params);
  return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar/><main className="min-w-0 flex-1 p-4 pt-20 sm:px-8 md:py-10"><div className="mx-auto max-w-6xl space-y-7">
    <header className="flex flex-wrap items-start justify-between gap-4"><div>
      <p className="mb-3 text-xs text-text-muted"><Link to="/participants" className="hover:text-brand-primary">Identidad</Link><span className="mx-2" aria-hidden="true">/</span>Carnets y lotes</p>
      <h1 className="text-3xl font-bold tracking-tight">Carnets y lotes</h1><p className="mt-2 text-sm text-text-secondary">Encontrá un carnet y consultá en qué lote se generó.</p>
    </div><button type="button" onClick={reload} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-surface disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true"/>Actualizar</button></header>
    <p className="flex items-start gap-3 rounded-xl border border-warning/20 bg-warning/[.06] px-4 py-3 text-sm text-text-secondary"><Info size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden="true"/>El vencimiento del PDF no afecta la validez del carnet.</p>
    <section aria-label="Buscar y filtrar lotes" className="flex flex-wrap items-end gap-3">
      <label className="min-w-56 flex-1"><span className="sr-only">Buscar persona, correo actual, DNI, carnet o lote</span><span className="relative block"><Search size={18} className="absolute left-4 top-4 text-text-muted" aria-hidden="true"/><input value={search} maxLength={160} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Buscar persona, DNI o lote…" className="min-h-12 w-full rounded-xl border border-border bg-surface py-3 pl-11 pr-4 text-sm outline-none focus:ring-2 focus:ring-brand-primary"/></span></label>
      <label><span className="sr-only">Estado del lote</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="min-h-12 w-full min-w-48 rounded-xl border border-border bg-surface px-4 text-sm outline-none focus:ring-2 focus:ring-brand-primary"><option value="">Todos los estados</option>{Object.entries(printHistoryStatus).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </section>
    {profileId && <p className="rounded-lg bg-surface p-3 text-sm">Mostrando los lotes de la persona seleccionada. <Link className="text-brand-primary underline" to={'/participants?profileId=' + profileId}>Volver a su perfil</Link> · <button type="button" onClick={() => { setSearchParams({}); setPage(1); setSearch(''); }} className="underline">Ver todas las personas</button></p>}
    {loading && <p role="status" className="py-10 text-center text-sm text-text-secondary">Buscando lotes…</p>}
    {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{error}</p>}
    {data && <PrintHistoryTable data={data} page={page} selectedJob={selectedJob} onSelect={setSelectedJob} onPageChange={setPage}/>}
    {selectedJob && <CardPrintHistoryDetail key={selectedJob} jobId={selectedJob} onChanged={reload} onClose={() => setSelectedJob(null)}/>}
  </div></main></div>;
}
