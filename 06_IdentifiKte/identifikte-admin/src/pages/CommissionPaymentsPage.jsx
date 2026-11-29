import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import CommissionAccount from '../components/commissions/CommissionAccount';
import { useCommissionOrganizations } from '../hooks/useCommissionOrganizations';
export default function CommissionPaymentsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const organizations = useCommissionOrganizations(search, page);
  return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar /><main className="min-w-0 flex-1 p-4 sm:p-8"><div className="mx-auto max-w-5xl space-y-6">
    <header><Link to="/superadmin/reports" className="text-sm text-brand-primary underline">Volver a reportes</Link><h1 className="mt-3 text-2xl font-bold">Pagos de comisiones a IdentifiKte</h1><p className="mt-2 text-sm text-text-secondary">Registrá transferencias y recibos de efectivo, adjuntá comprobantes y conciliá los ingresos por organización.</p></header>
    <section className="rounded-xl border border-border bg-surface p-4"><label className="block text-sm">Buscar organización<input className="mt-1 w-full rounded border border-border bg-background p-2" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
      {organizations.error && <p role="alert" className="mt-2 text-sm text-danger">{organizations.error}</p>}
      {organizations.loading && <p role="status" className="mt-2 text-sm">Buscando…</p>}
      <div className="mt-3 flex flex-wrap gap-2">{organizations.organizations.map(org => <button key={org.id} disabled={organizations.loading} onClick={() => setSelected(org)} aria-pressed={selected?.id === org.id} className={`rounded border px-3 py-2 text-sm ${selected?.id === org.id ? 'border-brand-primary text-brand-primary' : 'border-border'}`}>{org.name}</button>)}</div>
      {!organizations.loading && !organizations.organizations.length && <p className="mt-2 text-sm">No hay organizaciones con esa búsqueda.</p>}
      <div className="mt-3 flex gap-4 text-sm"><button disabled={page === 1 || organizations.loading} onClick={() => setPage(value => value - 1)}>Anterior</button><span>Página {page}</span><button disabled={page * 25 >= Number(organizations.total) || organizations.loading} onClick={() => setPage(value => value + 1)}>Siguiente</button></div>
    </section>
    {selected ? <CommissionAccount key={selected.id} organizationId={selected.id} superadmin /> : <p className="text-sm text-text-secondary">Elegí una organización para revisar su cuenta.</p>}
  </div></main></div>;
}
