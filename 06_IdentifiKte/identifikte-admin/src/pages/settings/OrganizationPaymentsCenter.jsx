import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, LifeBuoy, RotateCw } from 'lucide-react';
import api from '../../services/api';

const money = (amount, currency = 'ARS') => amount == null
  ? 'No informado'
  : new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency || 'ARS' }).format(Number(amount));
const dateTime = (value) => value ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin fecha informada';
const paymentStatus = (value) => ({ pending: 'Pendiente', paid: 'Aprobado', approved: 'Aprobado', rejected: 'Rechazado', failed: 'Rechazado', cancelled: 'Cancelado', canceled: 'Cancelado', refunded: 'Reembolsado', charged_back: 'En disputa', chargeback: 'En disputa' })[String(value || '').toLowerCase()] || 'En revisión';

export default function OrganizationPaymentsCenter() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [event, setEvent] = useState('');
  const [ticketType, setTicketType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reconciliationAvailable, setReconciliationAvailable] = useState(true);
  const [summary, setSummary] = useState([]);
  const [supportPayment, setSupportPayment] = useState(null);
  const [caseCategory, setCaseCategory] = useState('ticket_missing');
  const [caseDescription, setCaseDescription] = useState('');
  const [caseResult, setCaseResult] = useState('');
  const [refreshingId, setRefreshingId] = useState('');
  const [refreshResult, setRefreshResult] = useState(null);
  const [cases, setCases] = useState([]);
  const [caseDetail, setCaseDetail] = useState(null);
  const [caseMessage, setCaseMessage] = useState('');

  const query = useMemo(() => ({ page, limit: 20, ...(status && { status }), ...(event && { event }), ...(ticketType && { ticketType }), ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }), ...(to && { to: new Date(`${to}T23:59:59.999`).toISOString() }) }), [page, status, event, ticketType, from, to]);
  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await api.get('/api/organization/billing/payments', { params: query });
      const data = response.data?.data || {};
      setPayments(data.payments || []);
      setPages(Math.max(1, data.pages || 1));
      setReconciliationAvailable(data.reconciliationAvailable !== false);
      const financial = await api.get('/api/organization/billing/financial-summary').catch(() => null);
      setSummary(financial?.data?.data?.currencies || []);
      const support = await api.get('/api/organization/billing/cases').catch(() => null);
      setCases(support?.data?.data?.cases || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar los cobros.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 md:p-6" aria-labelledby="org-payments-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="org-payments-title" className="text-base font-bold text-text-primary">Cobros y liquidaciones</h3>
          <p className="mt-1 text-sm text-text-secondary">Consultá pagos de tus eventos. Pago aprobado y dinero disponible son estados distintos.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50"><RefreshCw size={15} aria-hidden="true" />Actualizar</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <label className="grid gap-1 text-xs font-medium text-text-secondary">Evento<input type="search" value={event} onChange={(eventInput) => { setPage(1); setEvent(eventInput.target.value); }} placeholder="Buscar evento" className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
        <label className="grid gap-1 text-xs font-medium text-text-secondary">Tipo de entrada<input type="search" value={ticketType} onChange={(eventInput) => { setPage(1); setTicketType(eventInput.target.value); }} placeholder="Buscar entrada" className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
        <label className="grid gap-1 text-xs font-medium text-text-secondary">Estado<select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Todos</option><option value="paid">Aprobados</option><option value="pending">Pendientes</option><option value="rejected">Rechazados</option><option value="refunded">Reembolsados</option><option value="charged_back">En disputa</option></select></label>
        <label className="grid gap-1 text-xs font-medium text-text-secondary">Desde<input type="date" value={from} onChange={(event) => { setPage(1); setFrom(event.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
        <label className="grid gap-1 text-xs font-medium text-text-secondary">Hasta<input type="date" value={to} onChange={(event) => { setPage(1); setTo(event.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
      </div>
      {!reconciliationAvailable && <p role="status" className="mt-4 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">La verificación detallada de Mercado Pago no está disponible todavía. Mostramos el historial guardado sin marcar pagos como verificados.</p>}
      {summary.length > 0 && <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{summary.map((item) => <article key={item.currency} className="rounded-xl border border-border-subtle bg-background/40 p-4"><p className="text-xs font-semibold text-text-muted">Ventas aprobadas · {item.currency}</p><p className="mt-1 text-lg font-bold text-text-primary">{money(item.grossConfirmed, item.currency)}</p><p className="mt-2 text-xs text-text-secondary">IdentifiKte confirmado: {money(item.platformFeeConfirmed, item.currency)}</p><p className="text-xs text-text-secondary">MP informado: {money(item.processorFeeConfirmed, item.currency)}</p>{item.netReceivedConfirmed != null && <p className="mt-2 text-xs text-text-secondary">Neto {item.netReceivedConfirmedComplete ? 'confirmado' : `confirmado en ${item.netReceivedConfirmedCount} de ${item.approvedCount} pagos`}: {money(item.netReceivedConfirmed, item.currency)}</p>}<p className="mt-2 border-t border-border-subtle pt-2 text-xs text-text-secondary">Neto calculado estimado: {money(item.estimatedOrganizationNet, item.currency)}</p><p className="mt-1 text-[11px] text-text-muted">Saldo disponible: no verificable desde este resumen.</p></article>)}</div>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
      {loading ? <p className="py-8 text-center text-sm text-text-muted">Cargando operaciones…</p> : payments.length === 0 ? <p className="py-8 text-center text-sm text-text-muted">No hay pagos para estos filtros.</p> : (
        <div className="mt-4 divide-y divide-border-subtle rounded-xl border border-border-subtle">
          {payments.map((item) => <article key={item.registration_id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] md:items-center">
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-text-primary">{item.event_name} · {item.ticket_type || 'Entrada'}</p><p className="mt-1 text-xs text-text-muted">{dateTime(item.paid_at || item.created_at)} · Ref. {item.provider_payment_id || item.registration_id}</p></div>
            <div><p className="text-xs text-text-muted">Importe pagado</p><p className="text-sm font-semibold text-text-primary">{money(item.buyer_total ?? item.ticket_price, item.currency)}</p></div>
            <div><p className="text-xs text-text-muted">Comisión IdentifiKte</p><p className="text-sm text-text-primary">{money(item.identifikte_fee_amount, item.currency)}</p></div>
            <div><p className="text-xs text-text-muted">Pago / verificación</p><p className="text-sm font-semibold text-text-primary">{paymentStatus(item.payment_status)}</p><p className="text-xs text-text-secondary">{{ verified: 'Verificado con Mercado Pago', discrepancy: 'Requiere revisión', pending: 'Verificación pendiente', not_checked: 'Aún no verificado' }[item.financialVerification] || 'Aún no verificado'}</p><p className="text-xs text-text-secondary">{item.verified_money_release_date || item.money_release_date ? `Fecha prevista informada por Mercado Pago: ${dateTime(item.verified_money_release_date || item.money_release_date)}` : 'Fecha de disponibilidad no confirmada por Mercado Pago'}</p><p className="mt-1 text-xs text-text-muted">Cargo MP confirmado: {money(item.verified_processor_fee ?? item.processor_fee, item.currency)}{item.verified_net_received_amount != null && ` · Neto informado: ${money(item.verified_net_received_amount, item.currency)}`}</p>{item.reconciliation_discrepancies?.length > 0 && <p className="mt-1 text-xs font-semibold text-danger">Diferencias: {item.reconciliation_discrepancies.join(', ')}</p>}</div>
            <div className="flex flex-wrap gap-3 md:col-span-full">
              {item.payment_provider === 'mercadopago' && item.provider_payment_id && <><button type="button" onClick={async () => { setRefreshingId(item.registration_id); setRefreshResult(null); try { const response = await api.post(`/api/organization/billing/payments/${item.registration_id}/refresh`); setRefreshResult({ id: item.registration_id, data: response.data?.data }); } catch (error) { setRefreshResult({ id: item.registration_id, error: error.response?.data?.error?.message || 'No pudimos consultar Mercado Pago.' }); } finally { setRefreshingId(''); } }} disabled={refreshingId === item.registration_id} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-brand-primary hover:underline disabled:opacity-50"><RotateCw size={13} aria-hidden="true" />{refreshingId === item.registration_id ? 'Consultando…' : 'Actualizar estado'}</button><a className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-brand-primary hover:underline" href="https://www.mercadopago.com.ar/" target="_blank" rel="noreferrer">Consultar en Mercado Pago <ExternalLink size={12} aria-hidden="true" /></a></>}
              <button type="button" onClick={() => { setSupportPayment(item); setCaseResult(''); setCaseDescription(''); }} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-text-primary hover:text-brand-primary"><LifeBuoy size={14} aria-hidden="true" />Necesito ayuda con este pago</button>
            </div>
            {refreshResult?.id === item.registration_id && <div role="status" className="rounded-lg border border-border-subtle bg-background/40 p-3 text-xs text-text-secondary md:col-span-full">{refreshResult.error || <><strong className="text-text-primary">Mercado Pago informa {refreshResult.data.providerPaymentStatus}.</strong> {refreshResult.data.moneyReleaseDate ? `Fecha prevista informada: ${dateTime(refreshResult.data.moneyReleaseDate)}.` : 'Fecha de disponibilidad no confirmada por Mercado Pago.'} {refreshResult.data.confirmedNetReceived != null && `Neto informado: ${money(refreshResult.data.confirmedNetReceived, refreshResult.data.currency)}.`} {refreshResult.data.mismatches.length > 0 && `Diferencias: ${refreshResult.data.mismatches.join(', ')}.`}</>}</div>}
          </article>)}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between text-sm text-text-secondary"><span>Página {page} de {pages}</span><div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="min-h-9 rounded-lg border border-border px-3 disabled:opacity-40">Anterior</button><button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)} className="min-h-9 rounded-lg border border-border px-3 disabled:opacity-40">Siguiente</button></div></div>
      <section className="mt-8 border-t border-border-subtle pt-5" aria-labelledby="financial-cases-title"><h4 id="financial-cases-title" className="text-sm font-bold text-text-primary">Casos de soporte</h4>{cases.length ? <div className="mt-3 divide-y divide-border-subtle rounded-xl border border-border-subtle">{cases.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><div><p className="text-sm font-semibold text-text-primary">{item.event_name || 'Operación financiera'} · {item.category.replaceAll('_', ' ')}</p><p className="text-xs text-text-muted">Caso {item.id} · {dateTime(item.updated_at)}</p><button type="button" className="mt-1 text-xs font-semibold text-brand-primary hover:underline" onClick={async () => { try { const response = await api.get(`/api/organization/billing/cases/${item.id}`); setCaseDetail(response.data?.data); } catch (error) { setError(error.response?.data?.error?.message || 'No pudimos abrir el caso.'); } }}>Ver historial</button></div><span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary">{{ open: 'Abierto', in_review: 'En revisión', waiting_reply: 'Esperando respuesta', referred_provider: 'Derivado al proveedor', resolved: 'Resuelto', closed: 'Cerrado' }[item.status] || item.status}</span></article>)}</div> : <p className="mt-2 text-sm text-text-muted">Todavía no hay casos de soporte.</p>}</section>
      {supportPayment && <div role="dialog" aria-modal="true" aria-labelledby="payment-help-title" className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4"><form className="w-full max-w-lg rounded-2xl border border-border bg-surface p-5 shadow-2xl" onSubmit={async (event) => { event.preventDefault(); try { const response = await api.post('/api/organization/billing/cases', { registrationId: supportPayment.registration_id, category: caseCategory, description: caseDescription }); setCaseResult(`Caso ${response.data?.data?.case?.id || ''} creado.`); } catch (error) { setCaseResult(error.response?.data?.error?.message || 'No pudimos crear el caso.'); } }}><h3 id="payment-help-title" className="text-lg font-bold text-text-primary">Ayuda con este pago</h3><p className="mt-1 text-sm text-text-secondary">Operación {supportPayment.registration_id} · {supportPayment.event_name}</p>{caseResult ? <p role="status" className="mt-4 text-sm text-text-primary">{caseResult}</p> : <><label className="mt-4 grid gap-1 text-sm text-text-secondary">¿Qué ocurrió?<select value={caseCategory} onChange={(event) => setCaseCategory(event.target.value)} className="min-h-11 rounded-lg border border-border bg-input-background px-3 text-text-primary"><option value="payment_missing">Mi pago no aparece</option><option value="ticket_missing">El comprador pagó, pero no tiene entrada</option><option value="funds_unavailable">Mi dinero todavía no está disponible</option><option value="amount_mismatch">El importe recibido es diferente</option><option value="refund">Necesito gestionar un reembolso</option><option value="duplicate_charge">Existe un cobro duplicado</option><option value="other">Otro problema</option></select></label><label className="mt-3 grid gap-1 text-sm text-text-secondary">Descripción<textarea required minLength={5} maxLength={4000} value={caseDescription} onChange={(event) => setCaseDescription(event.target.value)} className="min-h-24 rounded-lg border border-border bg-input-background p-3 text-text-primary" /></label><p className="mt-2 text-xs text-text-muted">No agregues credenciales ni datos completos de tarjetas.</p></>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { setSupportPayment(null); if (caseResult) void load(); }} className="min-h-10 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary">{caseResult ? 'Cerrar' : 'Cancelar'}</button>{!caseResult && <button type="submit" className="min-h-10 rounded-lg bg-brand-primary px-4 text-sm font-bold text-black">Crear caso</button>}</div></form></div>}
      {caseDetail && <div role="dialog" aria-modal="true" aria-labelledby="case-thread-title" className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4"><section className="w-full max-w-xl rounded-2xl border border-border bg-surface p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><h3 id="case-thread-title" className="text-lg font-bold text-text-primary">Historial del caso</h3><p className="text-xs text-text-muted">{caseDetail.case.id} · {caseDetail.case.status}</p></div><button type="button" onClick={() => setCaseDetail(null)} className="min-h-9 rounded-lg border border-border px-3 text-sm">Cerrar</button></div><div className="mt-4 max-h-72 space-y-3 overflow-y-auto">{caseDetail.messages.map((message) => <article key={message.id} className="rounded-xl bg-background p-3"><p className="text-[11px] font-semibold uppercase text-text-muted">{message.author_name || (message.author_role === 'superadmin' ? 'Soporte IdentifiKte' : 'Tu organización')} · {dateTime(message.created_at)}</p><p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{message.message}</p></article>)}</div>{caseDetail.case.status !== 'closed' && <form className="mt-4" onSubmit={async (event) => { event.preventDefault(); try { await api.post(`/api/organization/billing/cases/${caseDetail.case.id}/messages`, { message: caseMessage }); const response = await api.get(`/api/organization/billing/cases/${caseDetail.case.id}`); setCaseDetail(response.data?.data); setCaseMessage(''); void load(); } catch (error) { setError(error.response?.data?.error?.message || 'No pudimos enviar el mensaje.'); } }}><label className="grid gap-1 text-sm text-text-secondary">Responder<textarea required maxLength={4000} value={caseMessage} onChange={(event) => setCaseMessage(event.target.value)} className="min-h-20 rounded-lg border border-border bg-input-background p-3 text-text-primary" /></label><button type="submit" className="mt-3 min-h-10 rounded-lg bg-brand-primary px-4 text-sm font-bold text-black">Enviar mensaje</button></form>}</section></div>}
    </section>
  );
}
