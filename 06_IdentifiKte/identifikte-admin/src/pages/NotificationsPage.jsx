import { Bell, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useNotifications } from '../context/NotificationContext';

const formatTime = (value) => value
  ? new Date(value).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : 'Sin fecha';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { items, loading, error, reload, markRead } = useNotifications();

  const openNotification = async (item) => {
    if (!item.readAt) await markRead(item.id).catch(() => {});
    if (item.type === 'INCIDENT_ASSIGNED' && item.eventId && item.incidentId) {
      navigate(`/event/${item.eventId}/operations/incidents?incidentId=${encodeURIComponent(item.incidentId)}`);
    }
  };

  return <div className="flex min-h-screen bg-background text-text-primary">
    <Sidebar />
    <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-4xl">
        <div className="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-primary">Centro personal</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-text-primary">Notificaciones</h1>
            <p className="mt-1 text-sm text-text-secondary">Asignaciones y novedades operativas para tu equipo.</p>
          </div>
          <Button variant="secondary" size="compact" onClick={() => reload()} disabled={loading} aria-label="Actualizar notificaciones">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualizar
          </Button>
        </div>

        {error && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-semantic-error/30 bg-semantic-error/5 px-4 py-3 text-sm text-danger" role="alert"><span>{error}</span><button type="button" className="font-semibold underline" onClick={() => reload()}>Reintentar</button></div>}

        <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-surface" aria-label="Lista de notificaciones">
          {loading && !items.length ? <p className="px-5 py-10 text-center text-sm text-text-secondary">Cargando notificaciones…</p> : items.length ? <div className="divide-y divide-border-subtle">{items.map((item) => <button key={item.id} type="button" onClick={() => void openNotification(item)} className={`flex w-full items-start gap-4 px-4 py-4 text-left transition-colors hover:bg-surface-hover sm:px-5 ${item.readAt ? '' : 'bg-brand-primary/[0.04]'}`}>
            <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.readAt ? 'bg-background text-text-muted' : 'bg-brand-primary/10 text-brand-primary'}`}><Bell size={17} /></span>
            <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><strong className="text-sm text-text-primary">{item.title}</strong>{!item.readAt && <span className="rounded-full bg-brand-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-primary">Nueva</span>}</span><span className="mt-1 block text-sm text-text-secondary">{item.body}</span><span className="mt-2 block text-xs text-text-muted">{formatTime(item.createdAt)}{item.eventId ? ` · Evento ${item.eventId.slice(0, 8)}` : ''}</span></span>
          </button>)}</div> : <EmptyState icon={Bell} title="No tenés notificaciones nuevas." message="Las asignaciones y novedades operativas aparecerán aquí." compact />}
        </section>
      </div>
    </main>
  </div>;
}
