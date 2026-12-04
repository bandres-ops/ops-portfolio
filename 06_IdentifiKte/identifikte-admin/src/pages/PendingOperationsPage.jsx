import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Inbox, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from '../components/layout/Sidebar';
import { usePendingOperations } from '../hooks/usePendingOperations';
import PendingOperationList from '../components/pendingOperations/PendingOperationList';
import OperationAssignmentDialog from '../components/pendingOperations/OperationAssignmentDialog';
import { operationTypes, priorities } from '../components/pendingOperations/operationLabels';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/PageLoader';

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="flex min-w-[9.5rem] flex-1 flex-col gap-1.5">
      <span className="text-xs font-medium text-text-secondary">{label}</span>
      <span className="relative block">
        <select
          aria-label={label}
          value={value}
          onChange={onChange}
          className="report-select min-h-11 w-full appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-9 text-sm font-medium text-text-primary outline-none transition-colors hover:border-border-strong focus:border-brand-primary"
        >
          {children}
        </select>
        <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted" />
      </span>
    </label>
  );
}

export default function PendingOperationsPage() {
  const { user } = useAuth();
  const global = user?.accessScope === 'superadmin';
  const base = global ? '/api/superadmin/operations/pending' : '/api/organization/operations/pending';
  const [type, setType] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const filters = useMemo(() => ({ page, limit: 25, ...(type ? { type } : {}), ...(priority ? { priority } : {}), ...(assignee ? { assignee } : {}) }), [type, priority, assignee, page]);
  const { data, loading, error, reload } = usePendingOperations(base, filters);
  const filter = (setter) => (event) => { setter(event.target.value); setPage(1); };

  return (
    <div className="flex min-h-screen bg-background text-text-primary">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 sm:p-8">
        <div className="page-transition-enter mx-auto max-w-6xl space-y-6">
          <header className="border-b border-border-subtle pb-6">
            <h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">Operaciones pendientes</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
              Incidencias, cobros y reintentos de tus módulos, ordenados por prioridad y antigüedad. Se actualizan cada minuto mientras la pantalla está visible.
            </p>
            <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-muted">
              Asignar seguimiento no resuelve ni vuelve a ejecutar la operación. El estado se actualiza desde el módulo de origen.
            </p>
          </header>

          <section aria-label="Filtros de operaciones" className="flex flex-wrap items-end gap-4 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
            <FilterSelect label="Tipo" value={type} onChange={filter(setType)}>
              <option value="">Todos los tipos</option>
              {Object.entries(operationTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </FilterSelect>
            <FilterSelect label="Prioridad" value={priority} onChange={filter(setPriority)}>
              <option value="">Todas</option>
              {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </FilterSelect>
            <FilterSelect label="Responsable" value={assignee} onChange={filter(setAssignee)}>
              <option value="">Todos</option>
              <option value="me">Asignadas a mí</option>
              <option value="unassigned">Sin asignar</option>
            </FilterSelect>
            <Button variant="primary" onClick={reload} disabled={loading} leftIcon={<RefreshCw size={16} aria-hidden="true" />}>
              Actualizar bandeja
            </Button>
          </section>

          {loading && <PageLoader text="Consultando operaciones…" />}
          {error && (
            <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
              {error} No se pudo comprobar el estado actual.
            </p>
          )}

          {data && (
            <>
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-text-muted">
                <span className="font-semibold text-text-primary"><span className="table-number">{data.total}</span> pendientes</span>
                <span aria-hidden="true">·</span>
                <span>con estos filtros</span>
                <span aria-hidden="true">·</span>
                <span>Revisado: {new Date(data.checkedAt).toLocaleString('es-AR')}</span>
              </p>

              {!data.items.length ? (
                <EmptyState
                  icon={Inbox}
                  title={data.total ? 'No hay operaciones en esta página' : 'Bandeja al día'}
                  message={data.total ? 'No hay operaciones en esta página. Volvé a la anterior.' : 'No hay operaciones pendientes con estos filtros.'}
                />
              ) : (
                <PendingOperationList items={data.items} onAssign={setEditing} />
              )}

              <nav aria-label="Páginas de operaciones" className="flex items-center justify-between gap-4 pt-1">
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

          {editing && <OperationAssignmentDialog key={editing.key} item={editing} base={base} onClose={() => setEditing(null)} onSaved={reload} />}
        </div>
      </main>
    </div>
  );
}
