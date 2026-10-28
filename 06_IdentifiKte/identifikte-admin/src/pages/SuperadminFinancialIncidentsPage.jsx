import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, ChevronRight, Clock3, MessageSquareText, RefreshCw, Send } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';

const labels = { open: 'Abierto', in_review: 'En revisión', waiting_reply: 'Esperando respuesta', referred_provider: 'Derivado al proveedor', resolved: 'Resuelto', closed: 'Cerrado' };
const categoryLabels = { payment_missing: 'El pago no aparece', ticket_missing: 'Falta la entrada', funds_unavailable: 'Dinero no disponible', amount_mismatch: 'Importe diferente', refund: 'Consulta sobre una devolución', duplicate_charge: 'Posible cobro duplicado', other: 'Consulta general' };
const priorityLabels = { urgent: 'Urgente', high: 'Alta', normal: 'Normal' };
const reconciliationLabels = { queued: 'En espera de consulta', processing: 'Consultando Mercado Pago', retry: 'Se volverá a consultar', verified: 'Verificado', discrepancy: 'Diferencias para revisar', exhausted: 'Requiere revisión manual', lease_lost: 'La consulta se interrumpió', state_changed: 'Estado actualizado' };
const discrepancyLabels = { amount: 'El importe no coincide', currency: 'La moneda no coincide', payment_id: 'La referencia de pago no coincide', provider_payment_id: 'La referencia del proveedor no coincide', external_reference: 'La operación no coincide con la inscripción', metadata_registration_id: 'La inscripción informada por el proveedor no coincide', event_id: 'El evento no coincide', collector_id: 'La cuenta recaudadora no coincide', provider_status: 'El estado local y el del proveedor difieren', provider_terminal_status: 'El proveedor informa una devolución, cancelación o disputa' };
const errorLabels = { MERCADOPAGO_DISCONNECTED: 'La cuenta de Mercado Pago está desconectada', PROVIDER_LOOKUP_FAILED: 'Mercado Pago no pudo responder la consulta', ETIMEDOUT: 'La consulta tardó demasiado', ECONNABORTED: 'La consulta tardó demasiado' };
const dateTime = (value) => value && !Number.isNaN(Date.parse(value)) ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin fecha disponible';
const reasonForIssue = (issue) => {
  const mappedError = errorLabels[String(issue.last_error_code || '').toUpperCase()];
  const mismatches = (issue.discrepancies || []).map((key) => discrepancyLabels[key]).filter(Boolean);
  return mappedError || mismatches.join(' · ') || (issue.last_error_code ? 'No se pudo completar la verificación automática' : 'La operación necesita verificación');
};
const isPending = (value) => !['resolved', 'closed'].includes(value);
const statusTone = (value) => value === 'resolved' || value === 'closed'
  ? 'border-brand-primary/20 bg-brand-primary/10 text-brand-primary'
  : value === 'referred_provider' || value === 'waiting_reply'
    ? 'border-border bg-surface text-text-secondary'
    : 'border-warning/25 bg-warning/10 text-warning';

export default function SuperadminFinancialIncidentsPage() {
  const [cases, setCases] = useState([]);
  const [paymentIssues, setPaymentIssues] = useState([]);
  const [status, setStatus] = useState('');
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyCaseId, setBusyCaseId] = useState(null);
  const [error, setError] = useState('');
  const [replies, setReplies] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/api/superadmin/finance/incidents', { params: status ? { status } : {} });
      setCases(response.data?.data?.cases || []);
      setPaymentIssues(response.data?.data?.paymentIssues || []);
    } catch {
      setError('No se pudieron cargar las incidencias financieras. Actualizá para volver a consultar.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  const updateStatus = async (caseId, nextStatus) => {
    setBusyCaseId(caseId);
    try {
      await api.patch(`/api/superadmin/finance/incidents/${caseId}`, { status: nextStatus });
      await load();
    } catch {
      setError('No se pudo actualizar el caso. Intentá de nuevo.');
    } finally {
      setBusyCaseId(null);
    }
  };

  const sendReply = async (caseId, currentStatus) => {
    const message = String(replies[caseId] || '').trim();
    if (!message) return;
    setBusyCaseId(caseId);
    try {
      await api.patch(`/api/superadmin/finance/incidents/${caseId}`, { status: currentStatus, message });
      setReplies((current) => ({ ...current, [caseId]: '' }));
      await load();
    } catch {
      setError('No se pudo enviar la respuesta. Intentá de nuevo.');
    } finally {
      setBusyCaseId(null);
    }
  };

  const selectedCase = cases.find((item) => item.id === selectedCaseId) || cases[0];
  const pendingCount = cases.filter((item) => isPending(item.status)).length;

  return <div className="flex h-screen overflow-hidden bg-background">
    <Sidebar className="z-10" />
    <main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader badge="SUPERADMIN · FINANZAS" title="Incidencias financieras" subtitle="Revisá conciliaciones y respondé las consultas de las organizaciones desde una sola bandeja." actions={<button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-text-primary transition hover:border-brand-primary/40 disabled:opacity-50"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />Actualizar</button>} />

        {error && <p role="alert" className="mb-5 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</p>}

        <div aria-label="Resumen de la bandeja" className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-text-secondary"><span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" /><strong className="text-text-primary">{paymentIssues.length}</strong> conciliaciones por revisar</span>
          <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
          <span className="inline-flex items-center gap-2 text-text-secondary"><MessageSquareText size={15} className="text-brand-primary" aria-hidden="true" /><strong className="text-text-primary">{cases.length}</strong> casos {status ? 'en este estado' : 'en total'}</span>
          {!status && <><span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" /><span className="text-text-secondary"><strong className="text-text-primary">{pendingCount}</strong> por atender</span></>}
        </div>

        <section aria-labelledby="reconciliation-issues-title" className="mb-8 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning"><AlertCircle size={19} aria-hidden="true" /></span>
              <div><h2 id="reconciliation-issues-title" className="text-base font-bold text-text-primary sm:text-lg">Conciliaciones por revisar</h2><p className="text-xs text-text-secondary">Diferencias detectadas en pagos online</p></div>
            </div>
            <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary">{paymentIssues.length} {paymentIssues.length === 1 ? 'incidencia' : 'incidencias'}</span>
          </div>
          {paymentIssues.length > 0 ? <div className="divide-y divide-border-subtle">
            {paymentIssues.map((issue) => <article key={issue.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text-primary">{issue.organization_name} <span className="font-normal text-text-muted">· {issue.event_name}</span></p>
                <p className="mt-1 text-sm text-warning">{reasonForIssue(issue)}</p>
                <p className="mt-1 text-xs text-text-secondary">{reconciliationLabels[issue.status] || 'Necesita revisión'} · {issue.attempts} {issue.attempts === 1 ? 'intento' : 'intentos'}</p>
                <details className="mt-3 text-xs text-text-muted"><summary className="w-fit cursor-pointer font-semibold hover:text-text-primary">Ver referencias</summary><dl className="mt-3 grid gap-3 rounded-lg bg-background/60 p-3 sm:grid-cols-2"><div><dt>Inscripción</dt><dd className="break-all text-text-secondary">{issue.registration_id}</dd></div><div><dt>Pago Mercado Pago</dt><dd className="break-all text-text-secondary">{issue.provider_payment_id || 'Sin vincular'}</dd></div><div><dt>Última consulta</dt><dd className="text-text-secondary">{dateTime(issue.last_checked_at)}</dd></div>{issue.last_error_code && <div><dt>Diagnóstico técnico</dt><dd className="break-all text-text-secondary">{issue.last_error_code}</dd></div>}</dl></details>
              </div>
              <time className="text-xs text-text-muted">{dateTime(issue.updated_at)}</time>
            </article>)}
          </div> : <div className="flex items-center gap-3 px-5 py-5 sm:px-6"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Check size={17} aria-hidden="true" /></span><div><p className="text-sm font-semibold text-text-primary">{loading ? 'Consultando conciliaciones…' : 'Sin conciliaciones pendientes'}</p><p className="text-xs text-text-secondary">{loading ? 'Estamos verificando los pagos online.' : 'No hay diferencias que requieran revisión en este momento.'}</p></div></div>}
        </section>

        <section aria-labelledby="financial-cases-title" className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle px-5 py-5 sm:px-6">
            <div><h2 id="financial-cases-title" className="text-lg font-bold text-text-primary">Consultas de organizaciones</h2><p className="mt-1 text-sm text-text-secondary">Seleccioná un caso para ver su detalle y responder.</p></div>
            <label className="grid gap-1.5 text-xs font-semibold text-text-secondary">Filtrar por estado<select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-10 min-w-44 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Todos los estados</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>

          {cases.length > 0 ? <div className="grid min-w-0 lg:grid-cols-[minmax(16rem,21rem)_minmax(0,1fr)]">
            <div aria-label="Lista de casos" className="max-h-80 overflow-y-auto border-b border-border-subtle lg:max-h-[38rem] lg:border-b-0 lg:border-r">
              {cases.map((item) => <button key={item.id} type="button" onClick={() => setSelectedCaseId(item.id)} aria-pressed={selectedCase?.id === item.id} className={`flex w-full min-w-0 items-start gap-3 border-b border-border-subtle px-4 py-4 text-left transition last:border-b-0 hover:bg-background/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary ${selectedCase?.id === item.id ? 'border-l-[3px] border-l-brand-primary bg-brand-primary/[0.06] pl-[13px]' : 'border-l-[3px] border-l-transparent pl-[13px]'}`}>
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${isPending(item.status) ? 'bg-warning' : 'bg-brand-primary'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text-primary">{item.organization_name}</span><span className="mt-1 block truncate text-xs text-text-secondary">{categoryLabels[item.category] || 'Consulta'}</span><span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-muted"><span>{labels[item.status] || item.status}</span><span aria-hidden="true">·</span><span>{priorityLabels[item.priority] || 'Normal'}</span></span></span>
                <ChevronRight size={16} className="mt-1 shrink-0 text-text-muted" aria-hidden="true" />
              </button>)}
            </div>

            {selectedCase && <article key={selectedCase.id} className="min-w-0 p-5 sm:p-6 lg:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-5">
                <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Caso {String(selectedCase.id).slice(0, 8)}</p><h3 className="mt-1 text-xl font-bold text-text-primary">{selectedCase.organization_name}</h3><p className="mt-1 text-sm text-text-secondary">{selectedCase.event_name || 'Consulta de la organización'}</p></div>
                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(selectedCase.status)}`}>{labels[selectedCase.status] || selectedCase.status}</span>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 border-b border-border-subtle py-4 text-xs text-text-secondary"><span><span className="text-text-muted">Motivo</span> · {categoryLabels[selectedCase.category] || 'Consulta'}</span><span><span className="text-text-muted">Prioridad</span> · {priorityLabels[selectedCase.priority] || 'Normal'}</span><span className="inline-flex items-center gap-1"><Clock3 size={13} aria-hidden="true" /> Actualizado {dateTime(selectedCase.updated_at)}</span></div>

              <div className="py-5"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Consulta recibida</p><p className="whitespace-pre-wrap break-words text-sm leading-6 text-text-primary">{selectedCase.description}</p><details className="mt-4 text-xs text-text-muted"><summary className="w-fit cursor-pointer font-semibold hover:text-text-primary">Referencia interna</summary><p className="mt-2 break-all">Caso {selectedCase.id} · Inscripción {selectedCase.registration_id || 'Sin operación asociada'}</p></details></div>

              <div className="border-t border-border-subtle pt-5"><div className="flex flex-wrap items-end justify-between gap-4"><div><h4 className="text-sm font-bold text-text-primary">Responder al organizador</h4><p className="mt-1 text-xs text-text-secondary">La respuesta se enviará a la organización.</p></div><label className="grid gap-1 text-xs font-semibold text-text-secondary">Estado del caso<select value={selectedCase.status} disabled={busyCaseId === selectedCase.id} onChange={(event) => void updateStatus(selectedCase.id, event.target.value)} className="min-h-10 min-w-44 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary disabled:opacity-50">{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
                <label className="mt-4 block"><span className="sr-only">Respuesta para {selectedCase.organization_name}</span><textarea maxLength={4000} value={replies[selectedCase.id] || ''} onChange={(event) => setReplies((current) => ({ ...current, [selectedCase.id]: event.target.value }))} placeholder="Escribí una respuesta clara para la organización…" className="min-h-28 w-full resize-y rounded-xl border border-border bg-input-background p-3 text-sm leading-6 text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none" /></label>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-text-muted">No incluyas datos completos de tarjetas ni credenciales.</span><button type="button" onClick={() => void sendReply(selectedCase.id, selectedCase.status)} disabled={busyCaseId === selectedCase.id || !String(replies[selectedCase.id] || '').trim()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-bold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"><Send size={15} aria-hidden="true" />{busyCaseId === selectedCase.id ? 'Enviando…' : 'Enviar respuesta'}</button></div>
              </div>
            </article>}
          </div> : <div className="flex flex-col items-center px-5 py-12 text-center"><span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-background text-text-secondary"><MessageSquareText size={20} aria-hidden="true" /></span><p className="text-sm font-semibold text-text-primary">{loading ? 'Cargando casos…' : 'No hay casos en este estado'}</p><p className="mt-1 max-w-sm text-xs text-text-secondary">{loading ? 'Estamos consultando las incidencias financieras.' : 'Probá con otro filtro para revisar las consultas de las organizaciones.'}</p></div>}
        </section>
      </div>
    </main>
  </div>;
}
