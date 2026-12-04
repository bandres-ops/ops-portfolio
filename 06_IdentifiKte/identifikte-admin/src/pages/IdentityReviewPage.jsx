import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { useIdentityReview } from '../hooks/useIdentityReview';
import IdentityReviewGroup from '../components/identity/IdentityReviewGroup';
import IdentityReviewDialog from '../components/identity/IdentityReviewDialog';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/PageLoader';

export default function IdentityReviewPage() {
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState('');
  const [includeReviewed, setIncludeReviewed] = useState(false);
  const [selection, setSelection] = useState(null);
  const filters = useMemo(() => ({ page, includeReviewed: String(includeReviewed), ...(kind ? { kind } : {}) }), [page, kind, includeReviewed]);
  const { data, error, loading, reload } = useIdentityReview(filters);

  return (
    <div className="flex min-h-screen bg-background text-text-primary">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 sm:p-8">
        <div className="page-transition-enter mx-auto max-w-5xl space-y-6">
          <header className="border-b border-border-subtle pb-6">
            <Link to="/participants" className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary">
              <ArrowLeft size={15} aria-hidden="true" /> Volver a participantes
            </Link>
            <h1 className="mt-3 text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">Revisión de identidad</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
              Compará DNI de inscripciones vinculadas y posibles duplicados. El correo y el nombre compartidos no prueban identidad.
            </p>
          </header>

          <section aria-label="Filtros de revisión" className="flex flex-wrap items-end gap-4 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
            <label className="flex min-w-[12rem] flex-col gap-1.5">
              <span className="text-xs font-medium text-text-secondary">Casos</span>
              <span className="relative block">
                <select
                  aria-label="Casos"
                  value={kind}
                  onChange={(event) => { setKind(event.target.value); setPage(1); }}
                  className="report-select min-h-11 w-full appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-9 text-sm font-medium text-text-primary outline-none transition-colors hover:border-border-strong focus:border-brand-primary"
                >
                  <option value="">Todos</option>
                  <option value="document_conflict">Conflictos de DNI</option>
                  <option value="possible_duplicate">Posibles duplicados</option>
                </select>
                <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted" />
              </span>
            </label>
            <label className="flex min-h-11 items-center gap-2.5 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={includeReviewed}
                onChange={(event) => { setIncludeReviewed(event.target.checked); setPage(1); }}
                className="h-4 w-4 rounded border-border bg-background text-brand-primary accent-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              />
              Incluir revisados como personas distintas
            </label>
            <Button variant="primary" onClick={reload} disabled={loading} leftIcon={<RefreshCw size={16} aria-hidden="true" />}>
              Actualizar revisión
            </Button>
          </section>

          {loading && <PageLoader text="Comparando documentos…" />}
          {error && (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">{error}</p>
          )}

          {data && (
            <>
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-text-muted">
                <span className="font-semibold text-text-primary"><span className="table-number">{data.total}</span> casos</span>
                <span aria-hidden="true">·</span>
                <span>con estos filtros</span>
                <span aria-hidden="true">·</span>
                <span><span className="table-number text-text-secondary">{data.reviewedCount}</span> revisados como personas distintas</span>
              </p>

              {data.partial && (
                <p role="alert" className="rounded-xl border border-warning/25 bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
                  Revisión parcial: se alcanzó el límite de 10.000 perfiles o inscripciones. No se puede concluir que el resto esté libre de conflictos ni descartar duplicados desde esta revisión.
                </p>
              )}

              {!data.items.length ? (
                <EmptyState
                  icon={ShieldCheck}
                  title={data.total ? 'No hay casos en esta página' : 'Sin casos pendientes'}
                  message={data.total
                    ? 'No hay casos en esta página. Volvé a la anterior.'
                    : data.partial
                      ? 'No se detectaron casos en los datos revisados; la revisión está incompleta.'
                      : 'No se detectaron casos pendientes con estos filtros.'}
                />
              ) : (
                <div className="space-y-4">
                  {data.items.map((group) => <IdentityReviewGroup key={group.id} group={group} onReview={setSelection} />)}
                </div>
              )}

              <nav aria-label="Páginas de identidad" className="flex items-center justify-between gap-4 pt-1">
                <Button variant="outline" size="compact" disabled={page === 1} onClick={() => setPage((value) => value - 1)} leftIcon={<ChevronLeft size={15} aria-hidden="true" />}>
                  Anterior
                </Button>
                <span className="text-sm text-text-secondary">Página <span className="table-number font-semibold text-text-primary">{page}</span></span>
                <Button variant="outline" size="compact" disabled={page * 25 >= data.total} onClick={() => setPage((value) => value + 1)} rightIcon={<ChevronRight size={15} aria-hidden="true" />}>
                  Siguiente
                </Button>
              </nav>
            </>
          )}

          {selection && <IdentityReviewDialog selection={selection} onClose={() => setSelection(null)} onSaved={reload} />}
        </div>
      </main>
    </div>
  );
}
