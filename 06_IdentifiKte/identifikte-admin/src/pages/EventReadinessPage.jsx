import { Link, useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { useEventReadiness } from '../hooks/useEventReadiness';

const labels = { ok: 'Sin incidencias detectadas', attention: 'Requiere revisión', blocked: 'Problema detectado', unverified: 'Sin verificar', not_applicable: 'No aplica' };
const colors = { ok: 'text-brand-primary', attention: 'text-amber-400', blocked: 'text-red-400', unverified: 'text-text-secondary', not_applicable: 'text-text-secondary' };
function ReviewSection({ section }) {
  return <section className="rounded-xl border border-border bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{section.title}</h2><Link className="text-sm text-brand-primary underline" to={section.href}>Revisar {section.title.toLowerCase()}</Link></div>
    <ul className="mt-4 divide-y divide-border">{section.checks.map(check => <li key={check.id} className="py-3">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium">{check.title}{check.count !== null && <span> · {check.count}</span>}</h3><span className={`text-sm ${colors[check.status]}`}>{labels[check.status]}</span></div>
      <p className="mt-1 text-sm text-text-secondary">{check.detail}</p>
    </li>)}</ul>
  </section>;
}
export default function EventReadinessPage() {
  const { eventId } = useParams();
  const { data, loading, error, reload } = useEventReadiness(eventId);
  return <div className="flex min-h-screen bg-background text-text-primary"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 p-4 sm:p-8"><div className="w-full space-y-5">
    <header><Link to={`/event/${eventId}`} className="text-sm text-brand-primary underline">Volver a inscripciones</Link><h1 className="mt-3 text-2xl font-bold">Revisión del evento</h1><p className="mt-2 text-sm text-text-secondary">Pagos, correos, datos, carnets y equipo en una sola consulta. Se actualiza cada minuto mientras esta pantalla está visible.</p><button onClick={reload} disabled={loading} className="mt-4 rounded bg-brand-primary px-4 py-2 text-background">Actualizar revisión</button></header>
    {loading && <p role="status">Revisando el evento…</p>}
    {error && <p role="alert" className="rounded border border-red-400 p-4">{error} El estado actual queda sin verificar.</p>}
    {data && <><section className="rounded-xl border border-border p-5"><h2 className="text-xl font-semibold">{data.event.name}</h2><p className={`mt-2 ${colors[data.summary.status]}`}>{labels[data.summary.status]}</p><p className="mt-2 text-sm text-text-secondary">Última revisión: {new Date(data.checkedAt).toLocaleString('es-AR')}</p><p className="mt-2 text-sm text-text-secondary">{data.note}</p><p className="mt-2 text-sm text-text-secondary">Un correo aceptado por el proveedor no confirma su entrega al destinatario.</p></section>
      {data.sections.map(section => <ReviewSection key={section.id} section={section} />)}
      {data.dataSamples.length > 0 && <section className="rounded-xl border border-border p-5"><h2 className="font-semibold">Ejemplos para revisar</h2><p className="mt-1 text-sm text-text-secondary">Hasta 20 inscripciones; no es la lista completa de incidencias.</p><ul className="mt-3 space-y-2">{data.dataSamples.map(sample => <li key={sample.registrationId}><strong>{sample.name}</strong>: {[...sample.fields, ...(sample.nameMismatch ? ['Nombre distinto en el perfil'] : [])].join(', ')}</li>)}</ul></section>}
    </>}
  </div></main></div>;
}
