import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileUp, LifeBuoy, RefreshCw, RotateCw, WalletCards, X } from 'lucide-react';
import api from '../../services/api';

const money = (amount, currency) => {
  if (amount == null || !Number.isFinite(Number(amount))) return 'Todavía no informado';
  if (!currency) return `${Number(amount).toLocaleString('es-AR')} · Moneda no informada`;
  return `${new Intl.NumberFormat('es-AR', { style: 'currency', currency: String(currency).toUpperCase() }).format(Number(amount))} ${String(currency).toUpperCase()}`;
};

const dateTime = (value) => value && !Number.isNaN(Date.parse(value))
  ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Sin fecha informada';

const paymentLabels = {
  pending: 'Esperando pago',
  in_process: 'En revisión',
  paid: 'Pagado',
  approved: 'Pagado',
  rejected: 'Rechazado',
  failed: 'Rechazado',
  cancelled: 'Cancelado',
  canceled: 'Cancelado',
  refunded: 'Devuelto',
  partially_refunded: 'Reembolso parcial',
  partial_refund: 'Reembolso parcial',
  charged_back: 'En disputa',
  chargeback: 'En disputa',
};

const caseStatusLabels = {
  open: 'Abierto',
  in_review: 'En revisión',
  waiting_reply: 'Esperando respuesta',
  referred_provider: 'Derivado al proveedor',
  resolved: 'Resuelto',
  closed: 'Cerrado',
};

const caseCategoryLabels = {
  payment_missing: 'El pago no aparece',
  ticket_missing: 'Falta la entrada',
  funds_unavailable: 'Dinero todavía no disponible',
  amount_mismatch: 'El importe no coincide',
  refund: 'Consulta sobre una devolución',
  duplicate_charge: 'Posible cobro duplicado',
  other: 'Consulta general',
};
const disputeStatusLabels = {
  open: 'Reclamo abierto', under_review: 'En revisión del proveedor',
  seller_favorable: 'Resuelto a favor del vendedor', seller_unfavorable: 'Contracargo confirmado',
  closed: 'Cerrado', unknown: 'Estado sin confirmar',
};

const statusTone = (status) => {
  if (['paid', 'approved'].includes(String(status).toLowerCase())) return 'border-brand-primary/30 bg-brand-primary/10 text-brand-primary';
  if (['rejected', 'failed', 'charged_back', 'chargeback'].includes(String(status).toLowerCase())) return 'border-danger/30 bg-danger/10 text-danger';
  if (['refunded', 'partially_refunded', 'partial_refund', 'cancelled', 'canceled'].includes(String(status).toLowerCase())) return 'border-border bg-background text-text-secondary';
  return 'border-warning/30 bg-warning/10 text-warning';
};

const paymentNet = (payment) => {
  const status = String(payment.payment_status || '').toLowerCase();
  if (!['paid', 'approved'].includes(status)) return { amount: null, label: 'Neto sin liquidación confirmada' };
  if (Number(payment.confirmed_refund_amount || 0) > 0 || Number(payment.refund_unknown_count || 0) > 0) {
    return { amount: null, label: 'Neto pendiente de conciliar el reembolso' };
  }
  const verified = payment.financialVerification === 'verified'
    && String(payment.verified_provider_status || '').toLowerCase() === 'approved'
    && payment.verified_net_received_amount != null;
  if (verified) return { amount: payment.verified_net_received_amount, label: 'Neto confirmado por Mercado Pago' };

  const gross = payment.buyer_total ?? payment.ticket_price;
  const processorFee = payment.verified_processor_fee;
  if (payment.financialVerification === 'verified'
      && String(payment.verified_provider_status || '').toLowerCase() === 'approved'
      && gross != null && payment.identifikte_fee_amount != null && processorFee != null) {
    return {
      amount: Number(gross) - Number(payment.identifikte_fee_amount) - Number(processorFee),
      label: 'Neto estimado con comisión solicitada y cargo MP conciliado',
    };
  }
  return { amount: null, label: 'Neto pendiente de conocer los cargos' };
};

export default function OrganizationPaymentsCenter() {
  const [payments, setPayments] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [status, setStatus] = useState('');
  const [event, setEvent] = useState('');
  const [ticketType, setTicketType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reconciliationAvailable, setReconciliationAvailable] = useState(true);
  const [summary, setSummary] = useState([]);
  const [refundsByCurrency, setRefundsByCurrency] = useState([]);
  const [connection, setConnection] = useState({ state: 'checking' });
  const [connecting, setConnecting] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [supportPayment, setSupportPayment] = useState(null);
  const [caseCategory, setCaseCategory] = useState('ticket_missing');
  const [caseDescription, setCaseDescription] = useState('');
  const [caseResult, setCaseResult] = useState('');
  const [refreshingId, setRefreshingId] = useState('');
  const [refreshResult, setRefreshResult] = useState(null);
  const [cases, setCases] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [disputesError, setDisputesError] = useState('');
  const [casesError, setCasesError] = useState('');
  const [caseDetail, setCaseDetail] = useState(null);
  const [caseMessage, setCaseMessage] = useState('');
  const [feeReport, setFeeReport] = useState(null);
  const [feeReportBusy, setFeeReportBusy] = useState(false);
  const [feeReportResult, setFeeReportResult] = useState(null);
  const [feeReportHistory, setFeeReportHistory] = useState([]);
  const [feeReportMovements, setFeeReportMovements] = useState([]);
  const [activeFeeReportId, setActiveFeeReportId] = useState('');

  const query = useMemo(() => ({
    page,
    limit: 20,
    ...(status && { status }),
    ...(event && { event }),
    ...(ticketType && { ticketType }),
    ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }),
    ...(to && { to: new Date(`${to}T23:59:59.999`).toISOString() }),
  }), [page, status, event, ticketType, from, to]);

  const summaryQuery = useMemo(() => {
    const filters = { ...query };
    delete filters.page;
    delete filters.limit;
    return filters;
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setSummaryError('');
    const [paymentsResult, summaryResult, casesResult, disputesResult] = await Promise.allSettled([
      api.get('/api/organization/billing/payments', { params: query }),
      api.get('/api/organization/billing/financial-summary', { params: summaryQuery }),
      api.get('/api/organization/billing/cases'),
      api.get('/api/organization/billing/disputes'),
    ]);

    if (paymentsResult.status === 'fulfilled') {
      const data = paymentsResult.value.data?.data || {};
      setPayments(data.payments || []);
      setTotal(Number(data.total || 0));
      setPages(Math.max(1, data.pages || 1));
      setReconciliationAvailable(data.reconciliationAvailable !== false);
    } else {
      setError('No pudimos cargar los pagos online. Actualizá para intentar de nuevo.');
      setPayments([]);
      setTotal(0);
    }

    if (summaryResult.status === 'fulfilled') {
      setSummary(summaryResult.value.data?.data?.currencies || []);
      setRefundsByCurrency(summaryResult.value.data?.data?.refundsByCurrency || []);
    } else {
      setSummary([]);
      setRefundsByCurrency([]);
      setSummaryError('No pudimos cargar el resumen de pagos. Actualizá para intentar de nuevo.');
    }

    if (casesResult.status === 'fulfilled') {
      setCases(casesResult.value.data?.data?.cases || []);
      setCasesError('');
    } else {
      setCases([]);
      setCasesError('No pudimos cargar tus casos de soporte. Actualizá para volver a consultar.');
    }
    if (disputesResult.status === 'fulfilled') {
      setDisputes(disputesResult.value.data?.data?.disputes || []);
      setDisputesError('');
    } else {
      setDisputes([]);
      setDisputesError('No pudimos cargar los reclamos registrados.');
    }
    setLoading(false);
  }, [query, summaryQuery]);

  const loadConnection = useCallback(async () => {
    try {
      const response = await api.get('/api/organization/billing/mercadopago/status');
      const data = response.data?.data || {};
      setConnection({ state: data.reconnectRequired ? 'reconnect' : data.isConnected ? 'connected' : 'disconnected', sellerId: data.sellerId, expiresAt: data.authorizationExpiresAt });
    } catch {
      setConnection({ state: 'unknown' });
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadConnection(); }, [loadConnection]);
  useEffect(() => {
    api.get('/api/organization/billing/mercadopago/fee-reports').then((response) => setFeeReportHistory(response.data?.data?.imports || [])).catch(() => setFeeReportHistory([]));
  }, []);

  const importFeeReport = async (submitEvent) => {
    submitEvent.preventDefault();
    if (!feeReport) return;
    setFeeReportBusy(true); setFeeReportResult(null);
    const form = new FormData(); form.append('file', feeReport);
    try {
      const response = await api.post('/api/organization/billing/mercadopago/fee-reports', form);
      setFeeReportResult({ data: response.data?.data || {} });
      setFeeReport(null);
      const history = await api.get('/api/organization/billing/mercadopago/fee-reports');
      setFeeReportHistory(history.data?.data?.imports || []);
      const importId = response.data?.data?.id;
      if (importId) {
        const movements = await api.get(`/api/organization/billing/mercadopago/fee-reports/${importId}/movements`);
        setActiveFeeReportId(importId); setFeeReportMovements(movements.data?.data?.movements || []);
      }
      await load();
    } catch (uploadError) {
      setFeeReportResult({ error: uploadError.response?.data?.error?.message || 'No pudimos importar el reporte. Revisá que sea un CSV de liquidaciones de Mercado Pago.' });
    } finally { setFeeReportBusy(false); }
  };

  const showFeeReport = async (importId) => {
    try {
      const response = await api.get(`/api/organization/billing/mercadopago/fee-reports/${importId}/movements`);
      setActiveFeeReportId(importId); setFeeReportMovements(response.data?.data?.movements || []);
    } catch { setFeeReportResult({ error: 'No pudimos cargar el detalle de esa conciliación.' }); }
  };

  const connectMercadoPago = async () => {
    try {
      setConnecting(true);
      const response = await api.get('/api/organization/billing/mercadopago/auth-url');
      if (response.data?.data?.url) window.location.assign(response.data.data.url);
      else setError('No pudimos iniciar la conexión con Mercado Pago.');
    } catch {
      setError('No pudimos iniciar la conexión con Mercado Pago. Intentá de nuevo en unos minutos.');
    } finally {
      setConnecting(false);
    }
  };

  const openSupport = (payment) => {
    setSupportPayment(payment);
    setCaseCategory('ticket_missing');
    setCaseDescription('');
    setCaseResult('');
  };

  const createSupportCase = async (submitEvent) => {
    submitEvent.preventDefault();
    try {
      await api.post('/api/organization/billing/cases', {
        registrationId: supportPayment.registration_id,
        category: caseCategory,
        description: caseDescription,
      });
      setCaseResult('Listo, enviamos el caso a soporte. Vas a poder seguirlo desde “Casos de soporte”.');
    } catch {
      setCaseResult('No pudimos crear el caso. Revisá la información e intentá de nuevo.');
    }
  };

  const refreshPayment = async (payment) => {
    setRefreshingId(payment.registration_id);
    setRefreshResult(null);
    try {
      const response = await api.post(`/api/organization/billing/payments/${payment.registration_id}/refresh`);
      setRefreshResult({ id: payment.registration_id, data: response.data?.data });
      await load();
    } catch {
      setRefreshResult({ id: payment.registration_id, error: 'No pudimos consultar Mercado Pago en este momento. Intentá de nuevo.' });
    } finally {
      setRefreshingId('');
    }
  };

  const openCase = async (id) => {
    try {
      const response = await api.get(`/api/organization/billing/cases/${id}`);
      setCaseDetail(response.data?.data);
    } catch {
      setError('No pudimos abrir el caso. Actualizá la lista e intentá de nuevo.');
    }
  };

  const sendCaseMessage = async (submitEvent) => {
    submitEvent.preventDefault();
    if (!caseDetail?.case?.id || !caseMessage.trim()) return;
    try {
      await api.post(`/api/organization/billing/cases/${caseDetail.case.id}/messages`, { message: caseMessage });
      const response = await api.get(`/api/organization/billing/cases/${caseDetail.case.id}`);
      setCaseDetail(response.data?.data);
      setCaseMessage('');
      await load();
    } catch {
      setError('No pudimos enviar el mensaje. Revisá tu conexión e intentá de nuevo.');
    }
  };

  return (
    <section className="space-y-6" aria-label="Centro de pagos online">
      <header className="flex justify-end">
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50">
          <RefreshCw size={15} aria-hidden="true" className={loading ? 'animate-spin' : ''} />Actualizar
        </button>
      </header>

      {connection.state === 'connected' && <div role="status" className="flex items-start gap-3 rounded-xl border border-brand-primary/20 bg-brand-primary/[0.06] p-4 text-sm text-text-secondary"><WalletCards size={19} className="mt-0.5 shrink-0 text-brand-text" aria-hidden="true" /><div><p><span className="font-semibold text-brand-text">Cuenta de Mercado Pago conectada.</span> Los eventos también deben tener habilitado Mercado Pago para aceptar pagos.</p><p className="mt-1 text-xs text-text-muted">ID del vendedor: {connection.sellerId || 'No informado'} · Autorización hasta: {dateTime(connection.expiresAt)}</p></div></div>}
      {connection.state === 'reconnect' && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/25 bg-warning/[0.08] p-4 text-sm text-text-secondary"><span className="flex items-start gap-3"><WalletCards size={19} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />La autorización de Mercado Pago requiere reconexión para verificar operaciones nuevas. El historial guardado sigue disponible.</span><button type="button" onClick={() => void connectMercadoPago()} disabled={connecting} className="min-h-10 shrink-0 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-50">{connecting ? 'Conectando…' : 'Reconectar cuenta'}</button></div>}
      {connection.state === 'unknown' && <p role="status" className="flex flex-wrap items-start gap-3 rounded-xl border border-warning/25 bg-warning/[0.06] p-4 text-sm text-text-secondary"><WalletCards size={19} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />No pudimos comprobar la conexión de Mercado Pago. Los pagos guardados siguen disponibles; actualizá para volver a consultar.</p>}
      {connection.state === 'checking' && <p role="status" className="py-2 text-sm text-text-muted">Comprobando la conexión de Mercado Pago…</p>}
      {connection.state === 'disconnected' && <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-warning/25 bg-warning/[0.08] p-4">
        <div className="flex items-start gap-3">
          <WalletCards size={19} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <div><p className="text-sm font-semibold text-text-primary">Conectá Mercado Pago para recibir nuevos pagos online</p><p className="mt-1 text-xs text-text-secondary">Las operaciones anteriores válidas siguen visibles aunque la cuenta esté desconectada.</p></div>
        </div>
        <button type="button" onClick={() => void connectMercadoPago()} disabled={connecting} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-50">
          {connecting ? 'Conectando…' : 'Conectar mi cuenta de Mercado Pago'}
        </button>
      </div>}

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6" aria-labelledby="mp-fee-report-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 id="mp-fee-report-title" className="text-sm font-bold text-text-primary">Conciliar comisiones con un reporte de Mercado Pago</h3><p className="mt-1 max-w-3xl text-xs leading-5 text-text-secondary">Descargá el reporte de liquidaciones desde Mercado Pago y cargalo acá. Se validará el ID del vendedor conectado; solo se confirman filas vinculadas sin ambigüedades a pagos de esta organización. El archivo no se conserva.</p></div>
        </div>
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={importFeeReport}>
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Reporte CSV<input type="file" accept=".csv,text/csv" required disabled={feeReportBusy || connection.state !== 'connected'} onChange={(event) => { setFeeReport(event.target.files?.[0] || null); setFeeReportResult(null); }} className="min-h-10 max-w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-2 file:py-1 file:text-text-primary" /></label>
          <button type="submit" disabled={!feeReport || feeReportBusy || connection.state !== 'connected'} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-4 text-sm font-bold text-on-brand disabled:opacity-50"><FileUp size={16} />{feeReportBusy ? 'Conciliando…' : 'Importar reporte'}</button>
        </form>
        {feeReportResult?.error && <p role="alert" className="mt-3 text-sm text-danger">{feeReportResult.error}</p>}
        {feeReportResult?.data && <p role="status" className="mt-3 text-sm text-text-secondary">{feeReportResult.data.duplicateFile ? 'Este archivo ya se había importado.' : 'Importación procesada.'} {feeReportResult.data.matchedRows ?? feeReportResult.data.matched_rows ?? 0} movimientos conciliados · {feeReportResult.data.pendingRows ?? feeReportResult.data.pending_rows ?? 0} pendientes. Las filas sin coincidencia quedan fuera de los importes confirmados.</p>}
        {feeReportHistory.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{feeReportHistory.slice(0, 3).map((item) => <button type="button" key={item.id} onClick={() => void showFeeReport(item.id)} className={`rounded-lg border px-3 py-2 text-left text-xs ${activeFeeReportId === item.id ? 'border-brand-primary/50 bg-brand-primary/5' : 'border-border-subtle'}`}><span className="block text-text-primary">Reporte {dateTime(item.createdAt)}</span><span className="mt-1 block text-text-muted">{item.matchedRows} conciliados · {item.pendingRows} pendientes · {item.totalRows} filas</span></button>)}</div>}
        {feeReportMovements.length > 0 && <div className="mt-3 overflow-x-auto border-y border-border-subtle"><table className="w-full min-w-[650px] text-left text-xs"><thead className="text-text-muted"><tr><th className="py-2 pr-3">Fecha</th><th className="px-3">Movimiento</th><th className="px-3">Referencia MP</th><th className="px-3">Comisión reportada</th><th className="py-2 pl-3">Conciliación</th></tr></thead><tbody className="divide-y divide-border-subtle">{feeReportMovements.map((item) => <tr key={item.id}><td className="py-2 pr-3 text-text-secondary">{dateTime(item.transactionDate)}</td><td className="px-3 text-text-secondary">{item.transactionType}</td><td className="px-3 text-text-secondary">{item.providerPaymentId || '—'}</td><td className="px-3 font-medium text-text-primary">{money(item.marketplaceFeeAmount, item.transactionCurrency)}</td><td className="py-2 pl-3"><span className={item.matchStatus === 'matched' ? 'text-brand-primary' : item.matchStatus === 'superseded' ? 'text-text-muted' : 'text-warning'}>{item.matchStatus === 'matched' ? 'Confirmada' : item.matchStatus === 'superseded' ? 'Conciliada en un reporte posterior' : item.matchStatus === 'duplicate' ? 'Duplicada' : item.matchStatus === 'unsupported' ? 'Tipo no admitido' : ({ payment_not_found: 'Pago no encontrado', currency_mismatch: 'Moneda distinta', amount_mismatch: 'Importe distinto', settlement_not_found: 'Liquidación base pendiente', reversal_exceeds_payment: 'Reversión supera el pago', report_conflict: 'Valores distintos en reportes' }[item.matchReason] || 'Pendiente de revisión')}</span></td></tr>)}</tbody></table></div>}
      </section>

      <section aria-label="Resumen de pagos online" className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6">
        <h3 className="mb-4 text-sm font-bold text-text-primary">Resumen de cobros online</h3>
        {summary.length ? summary.map((item) => <div key={item.currency} className="border-b border-border-subtle py-5 first:pt-0 last:border-0 last:pb-0">
          <p className="mb-3 text-xs font-semibold text-text-secondary">Importes en {item.currency}</p>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-text-muted">Cobros online aprobados</dt><dd className="financial-value mt-1 text-lg font-bold text-text-primary">{money(item.grossConfirmed, item.currency)}</dd></div>
            <div><dt className="text-xs text-text-muted">Comisión solicitada</dt><dd className="financial-value mt-1 text-lg font-semibold text-text-primary">{money(item.platformFeeRequested, item.currency)}</dd><p className="mt-1 text-xs text-text-muted">Calculada al iniciar el checkout; no confirma cobro</p></div>
            <div><dt className="text-xs text-text-muted">Comisión confirmada</dt><dd className="financial-value mt-1 text-lg font-semibold text-text-primary">{money(item.platformFeeConfirmed, item.currency)}</dd><p className="mt-1 text-xs text-text-muted">{item.platformFeeUnknownCount || 0} operaciones sin conciliación</p></div>
            <div><dt className="text-xs text-text-muted">Cargos de Mercado Pago</dt><dd className="financial-value mt-1 text-lg font-semibold text-text-primary">{money(item.processorFeeConfirmed, item.currency)}</dd></div>
            <div><dt className="text-xs text-text-muted">Neto confirmado por MP</dt><dd className="financial-value mt-1 text-lg font-semibold text-text-primary">{money(item.netReceivedConfirmed, item.currency)}</dd><p className="mt-1 text-xs text-text-muted">{item.netReceivedConfirmedCount || 0} pagos verificados{item.netReceivedConfirmedComplete ? '' : ' · parcial'}</p></div>
            <div><dt className="text-xs text-text-muted">Neto estimado</dt><dd className="financial-value mt-1 text-lg font-semibold text-text-primary">{money(item.estimatedOrganizationNet, item.currency)}</dd><p className="mt-1 text-xs text-text-muted">No es un saldo disponible</p></div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-secondary">
            <p>{item.approvedCount} pagos aprobados · {item.pendingCount} esperando pago</p>
            <p>{item.approvedCount - (item.netReceivedConfirmedCount || 0)} operaciones sin neto confirmado por el proveedor</p>
          </div>
        </div>) : summaryError
          ? <p className="text-sm text-text-muted">No se pudo mostrar el resumen hasta que se recupere la consulta.</p>
          : <p className="text-sm text-text-secondary">Todavía no hay operaciones online para resumir. Los cobros manuales y las inscripciones gratuitas no se incluyen.</p>}
        <p className="mt-5 max-w-3xl border-t border-border-subtle pt-4 text-xs leading-5 text-text-muted">Mercado Pago administra la disponibilidad del dinero según las condiciones de la cuenta vendedora. Una fecha prevista de liberación no confirma que el dinero ya esté disponible. IdentifiKte no custodia ni libera estos fondos.</p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6" aria-labelledby="online-refunds-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 id="online-refunds-title" className="text-sm font-bold text-text-primary">Reembolsos informados por Mercado Pago</h3><span className="text-xs text-text-muted">Separados de las ventas brutas</span></div>
        {summaryError ? <p className="mt-2 text-sm text-text-muted">Reembolsos pendientes de consultar.</p> : summary.length === 0 ? <p className="mt-2 text-sm text-text-muted">No hay importes online resumidos.</p> : <div className="mt-3 divide-y divide-border-subtle">{summary.map((item) => {
          const refund = refundsByCurrency.find((row) => row.currency === item.currency);
          return <div key={item.currency} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0"><span className="text-sm text-text-secondary">{item.currency}</span><span className="text-sm font-semibold text-text-primary">{refund ? money(refund.confirmedAmount, refund.currency) : money(null, item.currency)}</span><span className="text-xs text-text-muted">{refund ? `${refund.confirmedCount} confirmados · ${refund.unknownCount} sin confirmar` : 'Sin datos confirmados'}</span></div>;
        })}</div>}
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6" aria-labelledby="online-disputes-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 id="online-disputes-title" className="text-sm font-bold text-text-primary">Reclamos y contracargos</h3><span className="text-xs text-text-muted">Consulta de solo lectura</span></div>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-text-secondary">Un reclamo abierto no significa que haya una pérdida confirmada. El vendedor asume los contracargos; Mercado Pago administra cualquier saldo negativo en la cuenta del vendedor. IdentifiKte no retiene ni libera los fondos de las entradas.</p>
        {disputesError ? <p role="alert" className="mt-3 text-sm text-danger">{disputesError}</p> : disputes.length === 0 ? <p className="mt-3 text-sm text-text-muted">No hay reclamos registrados por Mercado Pago.</p> : <div className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">{disputes.map((dispute, index) => <article key={`${dispute.caseType}-${dispute.eventName}-${dispute.updatedAt}-${index}`} className="flex flex-wrap items-start justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-text-primary">{dispute.eventName || 'Evento'}</p><p className="mt-1 text-xs text-text-secondary">{dispute.caseType === 'chargeback' ? 'Contracargo' : 'Reclamo'} · Pago del {dateTime(dispute.paymentDate || dispute.registrationDate)}</p><p className="mt-1 text-xs text-text-muted">Actualizado {dateTime(dispute.updatedAt || dispute.lastVerifiedAt)}</p>{dispute.resolution && <p className="mt-1 text-xs text-text-secondary">Resolución: {typeof dispute.resolution === 'string' ? dispute.resolution : dispute.resolution.type || dispute.resolution.status || 'Informada por Mercado Pago'}</p>}</div><div className="text-right"><span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary">{disputeStatusLabels[dispute.status] || dispute.providerStatus || 'Estado desconocido'}</span><p className="mt-2 text-sm font-semibold text-text-primary">{money(dispute.amount, dispute.currency)}</p></div></article>)}</div>}
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6" aria-labelledby="online-payment-list-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 id="online-payment-list-title" className="text-base font-bold text-text-primary">Operaciones de Mercado Pago</h3><p className="mt-1 text-sm text-text-secondary">Solo aparecen pagos online con proveedor y referencia verificables.</p></div>
          <span className="rounded-full border border-border px-2.5 py-1 text-xs text-text-secondary">{total} {total === 1 ? 'pago' : 'pagos'}</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Evento<input type="search" value={event} onChange={(inputEvent) => { setPage(1); setEvent(inputEvent.target.value); }} placeholder="Buscar evento" className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Tipo de entrada<input type="search" value={ticketType} onChange={(inputEvent) => { setPage(1); setTicketType(inputEvent.target.value); }} placeholder="Buscar entrada" className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Estado<select value={status} onChange={(inputEvent) => { setPage(1); setStatus(inputEvent.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"><option value="">Todos</option><option value="paid">Pagados</option><option value="pending">Esperando pago</option><option value="rejected">Rechazados</option><option value="refunded">Devueltos</option><option value="partially_refunded">Reembolso parcial</option><option value="charged_back">En disputa</option></select></label>
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Desde<input type="date" value={from} onChange={(inputEvent) => { setPage(1); setFrom(inputEvent.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
          <label className="grid gap-1 text-xs font-medium text-text-secondary">Hasta<input type="date" value={to} onChange={(inputEvent) => { setPage(1); setTo(inputEvent.target.value); }} className="min-h-10 rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary" /></label>
        </div>

        {!reconciliationAvailable && <p role="status" className="mt-4 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">La consulta detallada de Mercado Pago no está disponible. Los pagos se muestran sin marcarlos como verificados.</p>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        {summaryError && <p role="status" className="mt-3 text-xs text-text-muted">{summaryError}</p>}

        {loading ? <p className="py-8 text-center text-sm text-text-muted">Cargando pagos online…</p> : error ? <div className="py-8 text-center"><p className="text-sm font-semibold text-text-primary">No pudimos cargar las operaciones</p><p className="mt-1 text-sm text-text-secondary">Actualizá para intentar de nuevo.</p></div> : payments.length === 0 ? <div className="py-10 text-center">
          <p className="text-sm font-semibold text-text-primary">No hay pagos online para estos filtros</p>
          <p className="mt-1 text-sm text-text-secondary">Los cobros manuales y las inscripciones gratuitas no aparecen en esta lista.</p>
        </div> : <>
          <div className="mt-4 hidden overflow-x-auto border-y border-border-subtle lg:block">
            <table className="w-full min-w-[1080px] border-collapse text-left">
              <thead className="border-b border-border-subtle text-xs font-semibold text-text-secondary"><tr>
                <th scope="col" className="py-3 pr-4">Operación</th><th scope="col" className="py-3 px-3">Importe</th><th scope="col" className="py-3 px-3">Comisiones</th><th scope="col" className="py-3 px-3">Pago y verificación</th><th scope="col" className="py-3 px-3">Disponibilidad</th><th scope="col" className="py-3 pl-3 text-right">Acciones</th>
              </tr></thead>
              <tbody>{payments.map((payment) => {
            const net = paymentNet(payment);
            const label = paymentLabels[String(payment.payment_status || '').toLowerCase()] || 'En revisión';
            const releaseDate = payment.verified_money_release_date || payment.money_release_date;
            const verificationLabel = payment.financialVerification === 'verified'
              ? 'Datos consultados con Mercado Pago'
              : payment.financialVerification === 'discrepancy'
                ? 'Necesita revisión'
                : payment.financialVerification === 'pending'
                  ? 'Verificación en curso'
                  : 'Todavía no consultado';
            return <tr key={payment.registration_id} className="border-b border-border-subtle last:border-0 align-top">
              <td className="py-4 pr-4"><div className="min-w-0">
                <p className="text-sm font-semibold leading-5 text-text-primary">{payment.event_name || 'Evento'} · {payment.ticket_type || 'Entrada'}</p>
                <p className="mt-1 text-xs text-text-muted">Compra del {dateTime(payment.paid_at || payment.created_at)}</p>
                <p className="mt-1 text-xs text-text-secondary">Mercado Pago</p>
                {refreshResult?.id === payment.registration_id && <p role="status" className="mt-2 rounded-md bg-background/40 p-2 text-xs text-text-secondary">{refreshResult.error || <>Mercado Pago informa: {paymentLabels[String(refreshResult.data?.providerPaymentStatus || '').toLowerCase()] || 'En revisión'}. {refreshResult.data?.mismatches?.length > 0 && 'Hay una diferencia que necesita revisión; podés abrir un caso desde este pago.'}</>}</p>}
              </div></td>
              <td className="whitespace-nowrap px-3 py-4"><p className="text-sm font-semibold text-text-primary">{money(payment.buyer_total ?? payment.ticket_price, payment.currency)}</p></td>
              <td className="px-3 py-4"><p className="text-xs text-text-secondary">IdentifiKte solicitado: {money(payment.identifikte_fee_amount, payment.currency)}</p><p className="mt-1 text-xs text-text-secondary">Mercado Pago informado: {money(payment.verified_processor_fee ?? payment.processor_fee, payment.currency)}</p></td>
              <td className="px-3 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(payment.payment_status)}`}>{label}</span><p className="mt-1 text-xs text-text-secondary">{net.label}: {money(net.amount, payment.currency)}</p><p className="mt-1 text-[11px] text-text-muted">{verificationLabel}</p></td>
              <td className="max-w-52 px-3 py-4 text-xs text-text-muted">{releaseDate ? `Fecha prevista informada: ${dateTime(releaseDate)}` : 'Fecha de disponibilidad no confirmada por Mercado Pago'}</td>
              <td className="py-4 pl-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => setSelectedPayment(payment)} className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold text-text-primary hover:bg-background">Ver detalle</button><button type="button" onClick={() => openSupport(payment)} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-brand-primary hover:bg-brand-primary/5"><LifeBuoy size={14} aria-hidden="true" />Ayuda</button></div></td>
            </tr>;
          })}</tbody>
            </table>
          </div>
          <div className="mt-4 divide-y divide-border-subtle border-y border-border-subtle lg:hidden">{payments.map((payment) => {
            const net = paymentNet(payment);
            const label = paymentLabels[String(payment.payment_status || '').toLowerCase()] || 'En revisión';
            const releaseDate = payment.verified_money_release_date || payment.money_release_date;
            const verificationLabel = payment.financialVerification === 'verified' ? 'Consultado con Mercado Pago' : payment.financialVerification === 'discrepancy' ? 'Necesita revisión' : payment.financialVerification === 'pending' ? 'Verificación en curso' : 'Todavía no consultado';
            return <article key={payment.registration_id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-text-primary">{payment.event_name || 'Evento'} · {payment.ticket_type || 'Entrada'}</p><p className="mt-1 text-xs text-text-muted">{dateTime(payment.paid_at || payment.created_at)}</p></div><span className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(payment.payment_status)}`}>{label}</span></div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs"><div><dt className="text-text-muted">Pagó el participante</dt><dd className="mt-1 text-sm font-semibold text-text-primary">{money(payment.buyer_total ?? payment.ticket_price, payment.currency)}</dd></div><div><dt className="text-text-muted">Comisión IdentifiKte solicitada</dt><dd className="mt-1 text-sm text-text-primary">{money(payment.identifikte_fee_amount, payment.currency)}</dd></div><div><dt className="text-text-muted">Cargo de Mercado Pago</dt><dd className="mt-1 text-sm text-text-primary">{money(payment.verified_processor_fee ?? payment.processor_fee, payment.currency)}</dd></div><div><dt className="text-text-muted">{net.label}</dt><dd className="mt-1 text-sm text-text-primary">{money(net.amount, payment.currency)}</dd></div></dl>
              <p className="text-xs text-text-secondary">{verificationLabel} · {releaseDate ? `Fecha prevista informada: ${dateTime(releaseDate)}` : 'Fecha de disponibilidad no confirmada por Mercado Pago'}</p>
              <div className="flex gap-2"><button type="button" onClick={() => setSelectedPayment(payment)} className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold text-text-primary">Ver detalle</button><button type="button" onClick={() => openSupport(payment)} className="inline-flex min-h-9 items-center gap-1.5 px-2 text-xs font-semibold text-brand-primary"><LifeBuoy size={14} aria-hidden="true" />Necesito ayuda</button></div>
              {refreshResult?.id === payment.registration_id && <p role="status" className="text-xs text-text-secondary">{refreshResult.error || `Mercado Pago informa: ${paymentLabels[String(refreshResult.data?.providerPaymentStatus || '').toLowerCase()] || 'En revisión'}.`}</p>}
            </article>;
          })}</div>
        </>}

        <div className="mt-4 flex items-center justify-between text-sm text-text-secondary"><span>Página {page} de {pages}</span><div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="min-h-9 rounded-lg border border-border px-3 disabled:opacity-40">Anterior</button><button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => value + 1)} className="min-h-9 rounded-lg border border-border px-3 disabled:opacity-40">Siguiente</button></div></div>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 md:p-6" aria-labelledby="online-support-cases-title">
        <h3 id="online-support-cases-title" className="text-sm font-bold text-text-primary">Casos de soporte</h3>
        {casesError ? <p role="alert" className="mt-3 text-sm text-danger">{casesError}</p> : cases.length ? <div className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">{cases.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="text-sm font-semibold text-text-primary">{item.event_name || 'Consulta de la organización'} · {caseCategoryLabels[item.category] || 'Consulta'}</p><p className="mt-1 text-xs text-text-muted">Actualizado {dateTime(item.updated_at)}</p><button type="button" onClick={() => void openCase(item.id)} className="mt-1 text-xs font-semibold text-brand-primary hover:underline">Ver conversación</button></div>
          <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary">{caseStatusLabels[item.status] || 'En seguimiento'}</span>
        </article>)}</div> : <p className="mt-2 text-sm text-text-muted">Todavía no hay casos de soporte para esta organización.</p>}
      </section>

      {selectedPayment && <div role="dialog" aria-modal="true" aria-labelledby="online-payment-detail-title" className="fixed inset-0 z-[100] flex justify-end bg-black/60" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedPayment(null); }}>
        <section className="h-full w-full max-w-xl overflow-y-auto border-l border-border bg-surface p-5 text-text-primary shadow-2xl sm:p-6">
          <header className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
            <div><p className="text-xs font-semibold text-brand-primary">Pago online · Mercado Pago</p><h2 id="online-payment-detail-title" className="mt-1 text-xl font-bold">Información del pago</h2></div>
            <button type="button" onClick={() => setSelectedPayment(null)} aria-label="Cerrar detalle del pago" className="grid h-10 w-10 place-items-center rounded-lg border border-border text-text-secondary hover:bg-background"><X size={18} /></button>
          </header>
          <div className="mt-5 space-y-4">
            <div><p className="text-xs text-text-muted">Evento y entrada</p><p className="mt-1 text-sm font-semibold">{selectedPayment.event_name || 'Evento'} · {selectedPayment.ticket_type || 'Entrada'}</p></div>
            <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs text-text-muted">Fecha</p><p className="mt-1 text-sm">{dateTime(selectedPayment.paid_at || selectedPayment.created_at)}</p></div><div><p className="text-xs text-text-muted">Estado</p><p className="mt-1 text-sm font-semibold">{paymentLabels[String(selectedPayment.payment_status || '').toLowerCase()] || 'En revisión'}</p></div></div>
            <div className="rounded-xl border border-border-subtle bg-background/40 p-4"><h3 className="text-sm font-bold">Desglose</h3><div className="mt-3 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><span className="text-text-secondary">Pagó el participante</span><strong>{money(selectedPayment.buyer_total ?? selectedPayment.ticket_price, selectedPayment.currency)}</strong></div>
              <div className="flex justify-between gap-4"><span className="text-text-secondary">Comisión IdentifiKte solicitada</span><strong>{money(selectedPayment.identifikte_fee_amount, selectedPayment.currency)}</strong></div>
              <div className="flex justify-between gap-4"><span className="text-text-secondary">Cargo de Mercado Pago</span><strong>{money(selectedPayment.verified_processor_fee ?? selectedPayment.processor_fee, selectedPayment.currency)}</strong></div>
              {(() => { const net = paymentNet(selectedPayment); return <div className="flex justify-between gap-4 border-t border-border-subtle pt-3"><span className="text-text-secondary">{net.label}</span><strong>{money(net.amount, selectedPayment.currency)}</strong></div>; })()}
            </div>
              <p className="mt-3 text-xs leading-5 text-text-muted">Los importes confirmados provienen de Mercado Pago. Si el proveedor todavía no informó un cargo, se indica como pendiente; no se reemplaza por $0.</p>
            </div>
            <div className="rounded-xl border border-border-subtle p-4"><p className="text-xs text-text-muted">Disponibilidad del dinero</p><p className="mt-1 text-sm">{selectedPayment.verified_money_release_date || selectedPayment.money_release_date ? `Fecha prevista informada por Mercado Pago: ${dateTime(selectedPayment.verified_money_release_date || selectedPayment.money_release_date)}` : 'Mercado Pago todavía no confirmó cuándo estará disponible este dinero.'}</p></div>
            {selectedPayment.payment_provider === 'mercadopago' && selectedPayment.provider_payment_id && <button type="button" onClick={() => void refreshPayment(selectedPayment)} disabled={refreshingId === selectedPayment.registration_id} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-background disabled:opacity-50"><RotateCw size={15} className={refreshingId === selectedPayment.registration_id ? 'animate-spin' : ''} />{refreshingId === selectedPayment.registration_id ? 'Consultando…' : 'Actualizar estado'}</button>}
            <button type="button" onClick={() => { setSelectedPayment(null); openSupport(selectedPayment); }} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-bold text-on-brand"><LifeBuoy size={16} />Necesito ayuda con este pago</button>
            <details className="rounded-xl border border-border-subtle p-4">
              <summary className="cursor-pointer text-sm font-semibold text-text-secondary">Información para soporte</summary>
              <dl className="mt-3 space-y-2 text-xs"><div><dt className="text-text-muted">Referencia de la inscripción</dt><dd className="mt-0.5 break-all text-text-secondary">{selectedPayment.registration_id}</dd></div><div><dt className="text-text-muted">Referencia de Mercado Pago</dt><dd className="mt-0.5 break-all text-text-secondary">{selectedPayment.provider_payment_id || 'No disponible'}</dd></div><div><dt className="text-text-muted">Preferencia de pago</dt><dd className="mt-0.5 break-all text-text-secondary">{selectedPayment.provider_preference_id || 'No disponible'}</dd></div><div><dt className="text-text-muted">Verificación</dt><dd className="mt-0.5 text-text-secondary">{selectedPayment.financialVerification === 'discrepancy' ? 'Requiere revisión' : selectedPayment.financialVerification === 'verified' ? 'Consultado con Mercado Pago' : 'Pendiente de consulta'}</dd></div></dl>
            </details>
          </div>
        </section>
      </div>}

      {supportPayment && <div role="dialog" aria-modal="true" aria-labelledby="payment-help-title" className="fixed inset-0 z-[110] grid place-items-center bg-black/70 p-4"><form className="w-full max-w-lg rounded-2xl border border-border bg-surface p-5 shadow-2xl" onSubmit={createSupportCase}>
        <h2 id="payment-help-title" className="text-lg font-bold text-text-primary">Ayuda con este pago</h2><p className="mt-1 text-sm text-text-secondary">{supportPayment.event_name} · {supportPayment.ticket_type || 'Entrada'} · {dateTime(supportPayment.paid_at || supportPayment.created_at)}</p>
        {caseResult ? <p role="status" className="mt-4 rounded-lg border border-brand-primary/25 bg-brand-primary/10 p-3 text-sm text-text-primary">{caseResult}</p> : <>
          <p className="mt-3 text-xs text-text-muted">La referencia de la operación se adjunta al caso automáticamente.</p>
          <label className="mt-4 grid gap-1 text-sm text-text-secondary">¿Qué ocurrió?<select value={caseCategory} onChange={(event) => setCaseCategory(event.target.value)} className="min-h-11 rounded-lg border border-border bg-input-background px-3 text-text-primary"><option value="payment_missing">Mi pago no aparece</option><option value="ticket_missing">El comprador pagó, pero no tiene entrada</option><option value="funds_unavailable">Mi dinero todavía no está disponible</option><option value="amount_mismatch">El importe recibido es diferente</option><option value="refund">Necesito gestionar una devolución</option><option value="duplicate_charge">Existe un cobro duplicado</option><option value="other">Otro problema</option></select></label>
          <label className="mt-3 grid gap-1 text-sm text-text-secondary">Descripción<textarea required minLength={5} maxLength={4000} value={caseDescription} onChange={(event) => setCaseDescription(event.target.value)} className="min-h-24 rounded-lg border border-border bg-input-background p-3 text-text-primary" /></label>
          <p className="mt-2 text-xs text-text-muted">No agregues credenciales ni datos completos de tarjetas.</p>
        </>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { setSupportPayment(null); if (caseResult) void load(); }} className="min-h-10 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary">{caseResult ? 'Cerrar' : 'Cancelar'}</button>{!caseResult && <button type="submit" className="min-h-10 rounded-lg bg-brand-primary px-4 text-sm font-bold text-on-brand">Crear caso</button>}</div>
      </form></div>}

      {caseDetail && <div role="dialog" aria-modal="true" aria-labelledby="case-thread-title" className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-4"><section className="w-full max-w-xl rounded-2xl border border-border bg-surface p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><h2 id="case-thread-title" className="text-lg font-bold text-text-primary">Conversación con soporte</h2><p className="mt-1 text-xs text-text-muted">{caseStatusLabels[caseDetail.case.status] || 'En seguimiento'} · desde {dateTime(caseDetail.case.created_at)}</p></div><button type="button" onClick={() => setCaseDetail(null)} className="min-h-9 rounded-lg border border-border px-3 text-sm">Cerrar</button></div>
        <div className="mt-4 max-h-72 space-y-3 overflow-y-auto">{caseDetail.messages.map((message) => <article key={message.id} className="rounded-xl bg-background p-3"><p className="text-[11px] font-semibold text-text-muted">{message.author_name || (message.author_role === 'superadmin' ? 'Soporte IdentifiKte' : 'Tu organización')} · {dateTime(message.created_at)}</p><p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{message.message}</p></article>)}</div>
        {caseDetail.case.status !== 'closed' && <form className="mt-4" onSubmit={sendCaseMessage}><label className="grid gap-1 text-sm text-text-secondary">Responder<textarea required maxLength={4000} value={caseMessage} onChange={(event) => setCaseMessage(event.target.value)} className="min-h-20 rounded-lg border border-border bg-input-background p-3 text-text-primary" /></label><button type="submit" className="mt-3 min-h-10 rounded-lg bg-brand-primary px-4 text-sm font-bold text-on-brand">Enviar mensaje</button></form>}
      </section></div>}
    </section>
  );
}
