import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';

const labels = { open: 'Abierto', in_review: 'En revisión', waiting_reply: 'Esperando respuesta', referred_provider: 'Derivado al proveedor', resolved: 'Resuelto', closed: 'Cerrado' };
const categoryLabels = { payment_missing: 'El pago no aparece', ticket_missing: 'Falta la entrada', funds_unavailable: 'Dinero no disponible', amount_mismatch: 'Importe diferente', refund: 'Consulta sobre una devolución', duplicate_charge: 'Posible cobro duplicado', other: 'Consulta general' };
const priorityLabels = { urgent: 'Urgente', high: 'Alta', normal: 'Normal' };
const reconciliationLabels = { queued: 'En espera de consulta', processing: 'Consultando Mercado Pago', retry: 'Se volverá a consultar', verified: 'Verificado', discrepancy: 'Diferencias para revisar', exhausted: 'Requiere revisión manual', lease_lost: 'La consulta se interrumpió', state_changed: 'Estado actualizado' };
const discrepancyLabels = { amount: 'El importe no coincide', currency: 'La moneda no coincide', payment_id: 'La referencia de pago no coincide', provider_payment_id: 'La referencia del proveedor no coincide', external_reference: 'La operación no coincide con la inscripción', metadata_registration_id: 'La inscripción informada por el proveedor no coincide', event_id: 'El evento no coincide', collector_id: 'La cuenta recaudadora no coincide', provider_status: 'El estado local y el del proveedor difieren', provider_terminal_status: 'El proveedor informa una devolución, cancelación o disputa' };
const errorLabels = { MERCADOPAGO_DISCONNECTED: 'La cuenta de Mercado Pago está desconectada', PROVIDER_LOOKUP_FAILED: 'Mercado Pago no pudo responder la consulta', ETIMEDOUT: 'La consulta tardó demasiado', ECONNABORTED: 'La consulta tardó demasiado' };
const dateTime = (value) => value && !Number.isNaN(Date.parse(value)) ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin consulta completada';
const reasonForIssue = (issue) => {
  const mappedError = errorLabels[String(issue.last_error_code || '').toUpperCase()];
  const mismatches = (issue.discrepancies || []).map((key) => discrepancyLabels[key]).filter(Boolean);
  return mappedError || mismatches.join(' · ') || (issue.last_error_code ? 'No se pudo completar la verificación automática' : 'La operación necesita verificación');
};

export default function SuperadminFinancialIncidentsPage() {
  const [cases, setCases] = useState([]);
  const [paymentIssues, setPaymentIssues] = useState([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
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
    try {
      await api.patch(`/api/superadmin/finance/incidents/${caseId}`, { status: nextStatus });
      await load();
    } catch {
      setError('No se pudo actualizar el caso. Intentá de nuevo.');
    }
  };

  const sendReply = async (caseId, currentStatus) => {
    const message = String(replies[caseId] || '').trim();
    if (!message) return;
    try {
      await api.patch(`/api/superadmin/finance/incidents/${caseId}`, { status: currentStatus, message });
      setReplies((current) => ({ ...current, [caseId]: '' }));
      await load();
    } catch {
      setError('No se pudo enviar la respuesta. Intentá de nuevo.');
    }
  };

  return <div className="flex h-screen overflow-hidden bg-background">
    <Sidebar className="z-10" />
    <main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle pb-5">
          <div>
            <p className="text-sm font-semibold text-brand-primary">Superadmin · Finanzas</p>
            <h1 className="mt-1 text-3xl font-bold text-text-primary">Incidencias financieras</h1>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">Casos de soporte de todas las organizaciones e incidencias técnicas de conciliación. Esta bandeja es global; cada organización solo ve sus propios casos.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />Actualizar</button>
        </header>

        {error && <p role="alert" className="mb-4 border-l-2 border-danger bg-danger/10 p-3 text-sm text-danger">{error}</p>}

        <section aria-labelledby="reconciliation-issues-title" className="mb-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="reconciliation-issues-title" className="text-lg font-bold text-text-primary">Conciliaciones que requieren revisión</h2>
            <span className="text-xs text-text-muted">Incidencias automáticas de pagos online</span>
          </div>
          <div className="divide-y divide-border-subtle border-y border-border-subtle">
            {paymentIssues.map((issue) => <article key={issue.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <p className="text-sm font-semibold text-text-primary">{issue.organization_name} · {issue.event_name}</p>
                <p className="mt-1 text-sm text-warning">{reasonForIssue(issue)}</p>
                <p className="mt-1 text-xs text-text-secondary">Estado: {reconciliationLabels[issue.status] || 'Necesita revisión'} · {issue.attempts} intentos</p>
                <details className="mt-2 text-xs text-text-muted">
                  <summary className="cursor-pointer font-semibold">Referencias para diagnóstico</summary>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    <div><dt>Inscripción</dt><dd className="break-all text-text-secondary">{issue.registration_id}</dd></div>
                    <div><dt>Pago Mercado Pago</dt><dd className="break-all text-text-secondary">{issue.provider_payment_id || 'Sin vincular'}</dd></div>
                    <div><dt>Última consulta</dt><dd className="text-text-secondary">{dateTime(issue.last_checked_at)}</dd></div>
                    {issue.last_error_code && <div><dt>Diagnóstico técnico</dt><dd className="break-all text-text-secondary">{issue.last_error_code}</dd></div>}
                  </dl>
                </details>
              </div>
              <span className="text-xs text-text-muted">{dateTime(issue.updated_at)}</span>
            </article>)}
            {!loading && paymentIssues.length === 0 && <p className="py-6 text-sm text-text-secondary">No hay conciliaciones que requieran revisión.</p>}
          </div>
        </section>

        <section aria-labelledby="financial-cases-title">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <div><h2 id="financial-cases-title" className="text-lg font-bold text-text-primary">Casos de las organizaciones</h2><p className="mt-1 text-sm text-text-secondary">Conversaciones enviadas por organizadores a soporte de IdentifiKte.</p></div>
            <label className="grid gap-1 text-xs font-semibold text-text-secondary">Estado<select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Todos</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <div className="divide-y divide-border-subtle border-y border-border-subtle">
            {cases.map((item) => <article key={item.id} className="grid gap-4 py-4 md:grid-cols-[minmax(0,1fr)_13rem]">
              <div>
                <p className="text-sm font-bold text-text-primary">{item.organization_name} · {item.event_name || 'Consulta de la organización'}</p>
                <p className="mt-1 text-xs text-text-muted">Caso {String(item.id).slice(0, 8)} · Prioridad {priorityLabels[item.priority] || 'Normal'} · Actualizado {dateTime(item.updated_at)}</p>
                <p className="mt-3 text-xs font-medium text-text-secondary">{categoryLabels[item.category] || 'Consulta'}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{item.description}</p>
                <details className="mt-2 text-xs text-text-muted"><summary className="cursor-pointer font-semibold">Referencia interna</summary><p className="mt-1 break-all">Caso {item.id} · Inscripción {item.registration_id || 'Sin operación asociada'}</p></details>
                <label className="mt-3 grid gap-1 text-xs font-semibold text-text-secondary">Responder<textarea maxLength={4000} value={replies[item.id] || ''} onChange={(event) => setReplies((current) => ({ ...current, [item.id]: event.target.value }))} className="min-h-16 rounded-lg border border-border bg-input-background p-2 text-sm text-text-primary" /></label>
                <button type="button" onClick={() => void sendReply(item.id, item.status)} disabled={!String(replies[item.id] || '').trim()} className="mt-2 min-h-9 rounded-lg bg-brand-primary px-3 text-xs font-bold text-black disabled:opacity-50">Enviar respuesta</button>
              </div>
              <label className="grid content-start gap-1 text-xs font-semibold text-text-secondary">Estado<select value={item.status} onChange={(event) => void updateStatus(item.id, event.target.value)} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary">{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            </article>)}
            {!loading && cases.length === 0 && <p className="py-8 text-center text-sm text-text-secondary">No hay casos que coincidan con este estado.</p>}
          </div>
        </section>
      </div>
    </main>
  </div>;
}
