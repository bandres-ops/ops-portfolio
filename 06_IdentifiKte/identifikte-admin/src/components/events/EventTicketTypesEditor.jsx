import { useMemo, useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import TicketPriceSimulator from './TicketPriceSimulator';
import { estimateTicketPrice, PRICE_MODES } from '../../utils/ticketPricing';
import { CHECKOUT_PRO_TARIFF_CATALOG } from '../../config/checkoutProTariffCatalog';

const money = (value, currency) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency || 'ARS' }).format(Number(value || 0));
const makeTicket = (index = 0) => ({ id: globalThis.crypto?.randomUUID?.() || `ticket-${Date.now()}-${index}`, name: index === 0 ? 'General' : '', description: '', quantity: '', price: '', pricing_mode: PRICE_MODES.FINAL, active: true });
const EMPTY_TICKET_LIST = [makeTicket()];

export default function EventTicketTypesEditor({ tickets, onChange, eventCapacity, onEventCapacityChange, feePercent, tariffCatalog, currency = 'ARS', errors = {} }) {
  const effectiveTariffCatalog = tariffCatalog?.options?.length ? tariffCatalog : CHECKOUT_PRO_TARIFF_CATALOG;
  const [expandedId, setExpandedId] = useState(null);
  const rows = tickets?.length ? tickets : EMPTY_TICKET_LIST;
  const update = (id, key, value) => onChange(rows.map((ticket) => ticket.id === id ? { ...ticket, [key]: value } : ticket));
  const add = () => { const ticket = makeTicket(rows.length); onChange([...rows, ticket]); setExpandedId(ticket.id); };
  const remove = (ticket) => {
    if (ticket.soldCount > 0) update(ticket.id, 'active', false);
    else onChange(rows.filter((row) => row.id !== ticket.id));
  };
  const totals = useMemo(() => rows.filter((ticket) => ticket.active !== false).reduce((result, ticket) => {
    const count = Math.max(0, (Number(ticket.quantity) || 0) - (Number(ticket.soldCount) || 0));
    const periodRate = effectiveTariffCatalog.options.find((option) => option.id === ticket.payout_period)?.ratePercent ?? effectiveTariffCatalog.options[0]?.ratePercent;
    const selectedRate = ticket.estimated_rate === '' || ticket.estimated_rate == null ? periodRate : Number(ticket.estimated_rate);
    const rateKnown = Number.isFinite(Number(selectedRate)) && Number(selectedRate) >= 0 && Number(selectedRate) <= 100;
    const quote = estimateTicketPrice({ baseAmount: Number(ticket.price) || 0, currency, feePercent: feePercent ?? 0, pricingMode: ticket.pricing_mode || PRICE_MODES.FINAL, mpRatePercent: rateKnown ? selectedRate : 0, vatPercent: effectiveTariffCatalog.vatPercent });
    if (ticket.active !== false) {
      result.count += count;
      const buyerAmountKnown = feePercent != null || (ticket.pricing_mode || PRICE_MODES.FINAL) === PRICE_MODES.FINAL;
      result.grossKnown &&= buyerAmountKnown;
      result.feeKnown &&= feePercent != null;
      result.processingKnown &&= rateKnown && quote.vatKnown;
      result.netKnown &&= feePercent != null && rateKnown && quote.vatKnown;
      if (buyerAmountKnown) result.gross += quote.buyerTotal * count;
      if (feePercent != null) {
        result.fee += quote.platformFee * count;
        if (rateKnown && quote.vatKnown) result.processing += (quote.mpCost + quote.mpVat) * count;
        if (rateKnown && quote.vatKnown) result.net += quote.organizerNet * count;
      }
    }
    return result;
  }, { count: 0, gross: 0, grossKnown: true, fee: 0, feeKnown: true, processing: 0, processingKnown: true, net: 0, netKnown: true }), [rows, feePercent, effectiveTariffCatalog, currency]);

  return <section className="space-y-4" aria-label="Entradas y precios">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-bold text-text-primary">Entradas y precios</h3><p className="mt-1 text-sm text-text-secondary">Cada tipo conserva su precio, cupo y modalidad. La proyección no representa ventas confirmadas.</p></div><button type="button" onClick={add} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-primary/40 px-3 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10"><Plus size={16}/>Agregar entrada</button></div>
    <label className="block max-w-xs text-sm text-text-secondary">Capacidad total del evento<input aria-label="Capacidad total del evento" type="number" min="1" step="1" value={eventCapacity} onChange={(event) => onEventCapacityChange(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary"/><span className="mt-1 block text-xs text-text-muted">La suma de cupos por tipo no puede superar este límite.</span></label>
    {rows.map((ticket, index) => {
      const effectiveRate = ticket.estimated_rate === '' || ticket.estimated_rate == null ? effectiveTariffCatalog.options.find((option) => option.id === ticket.payout_period)?.ratePercent ?? effectiveTariffCatalog.options[0]?.ratePercent : Number(ticket.estimated_rate);
      const rateKnown = Number.isFinite(Number(effectiveRate)) && Number(effectiveRate) >= 0 && Number(effectiveRate) <= 100;
      const quote = estimateTicketPrice({ baseAmount: Number(ticket.price) || 0, currency, feePercent: feePercent ?? 0, pricingMode: ticket.pricing_mode || PRICE_MODES.FINAL, mpRatePercent: rateKnown ? effectiveRate : 0, vatPercent: effectiveTariffCatalog.vatPercent });
      const expanded = expandedId === ticket.id;
      return <article key={ticket.id} className={`rounded-xl border ${ticket.active === false ? 'border-border/50 opacity-70' : 'border-border'} bg-background/40 p-4`}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1.5fr_1fr_1fr_auto]">
          <label className="text-xs font-medium text-text-secondary">Nombre<input aria-label={`Nombre de entrada ${index + 1}`} disabled={ticket.active === false} value={ticket.name} onChange={(event) => update(ticket.id, 'name', event.target.value)} placeholder="General" maxLength={80} className="mt-1 block h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"/></label>
          <label className="text-xs font-medium text-text-secondary">Descripción (opcional)<input aria-label={`Descripción de entrada ${index + 1}`} disabled={ticket.active === false} value={ticket.description || ''} onChange={(event) => update(ticket.id, 'description', event.target.value)} maxLength={200} className="mt-1 block h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"/></label>
          <label className="text-xs font-medium text-text-secondary">Cantidad total · {Math.max(0, Number(ticket.quantity || 0) - Number(ticket.soldCount || 0))} disponibles<input aria-label={`Cantidad de entrada ${index + 1}`} type="number" min={ticket.soldCount || 0} step="1" disabled={ticket.active === false} value={ticket.quantity} onChange={(event) => update(ticket.id, 'quantity', event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"/></label>
          <label className="text-xs font-medium text-text-secondary">Precio ({currency})<input aria-label={`Precio de entrada ${index + 1}`} type="number" min="0" max="100000000" step="0.01" disabled={ticket.active === false} value={ticket.price} onChange={(event) => update(ticket.id, 'price', event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"/></label>
          <button type="button" disabled={rows.length === 1 && ticket.soldCount > 0} onClick={() => remove(ticket)} aria-label={ticket.soldCount > 0 ? `Desactivar entrada ${ticket.name}` : `Quitar entrada ${ticket.name || index + 1}`} className="self-end rounded-lg border border-border p-2.5 text-text-secondary hover:border-red-400/50 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={17}/></button>
          {errors[ticket.id] && <p role="alert" className="text-xs text-danger sm:col-span-2">{errors[ticket.id]}</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3"><div className="text-sm"><span className="text-text-secondary">{ticket.active === false ? 'Desactivada · conserva historial' : `Modalidad: ${ticket.pricing_mode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? 'Precio base + comisión' : 'Precio final'}`}</span><span className="mx-2 text-text-muted">·</span><strong className="text-text-primary">Comprador paga {(feePercent != null || (ticket.pricing_mode || PRICE_MODES.FINAL) === PRICE_MODES.FINAL) ? money(quote.buyerTotal, currency) : 'A consultar'}</strong><span className="mx-2 text-text-muted">·</span><strong className="text-brand-primary">Neto estimado {feePercent == null || !rateKnown || !quote.vatKnown ? 'a consultar' : money(quote.organizerNet, currency)}</strong></div><button type="button" aria-expanded={expanded} aria-controls={`ticket-simulator-${ticket.id}`} onClick={() => setExpandedId(expanded ? null : ticket.id)} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10">Ver desglose de comisiones<ChevronDown size={16} className={`transition-transform ${expanded ? 'rotate-180' : ''}`}/></button></div>
        <div id={`ticket-simulator-${ticket.id}`} hidden={!expanded} className="mt-4"><TicketPriceSimulator price={ticket.price} currency={currency} onPriceChange={(value) => update(ticket.id, 'price', value)} pricingMode={ticket.pricing_mode || PRICE_MODES.FINAL} onPricingModeChange={(value) => update(ticket.id, 'pricing_mode', value)} feePercent={feePercent} tariffCatalog={tariffCatalog} payoutPeriod={ticket.payout_period || '10-days'} onPayoutPeriodChange={(value) => update(ticket.id, 'payout_period', value)} estimatedRate={ticket.estimated_rate} onEstimatedRateChange={(value) => update(ticket.id, 'estimated_rate', value)} onUseCalculatedPrice={(value) => update(ticket.id, 'price', String(value))}/></div>
      </article>;
    })}
    <section className="rounded-xl border border-brand-primary/30 bg-brand-primary/[.06] p-4" aria-label="Resumen estimado del evento"><h4 className="font-bold text-text-primary">Resumen estimado del evento</h4><p className="mt-1 text-xs text-text-muted">Proyección si se venden todas las entradas activas; las tarifas de procesamiento se estiman por operación y pueden variar.</p><dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Metric label="Entradas disponibles" value={totals.count.toLocaleString('es-AR')}/><Metric label="Ingresos brutos" value={totals.grossKnown ? money(totals.gross, currency) : 'A consultar'}/><Metric label="Cargos MP estimados" value={totals.processingKnown ? money(totals.processing, currency) : 'A consultar'}/><Metric label="Comisión IdentifiKte estimada" value={totals.feeKnown ? money(totals.fee, currency) : 'A consultar'}/><Metric label="Neto estimado organización" value={totals.netKnown ? money(totals.net, currency) : 'A consultar'}/></dl></section>
  </section>;
}
function Metric({ label, value }) { return <div><dt className="text-xs text-text-secondary">{label}</dt><dd className="mt-1 font-bold text-text-primary">{value}</dd></div>; }
