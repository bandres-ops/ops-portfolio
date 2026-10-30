import { estimateTicketPrice, PRICE_MODES } from './ticketPricing';
import { CHECKOUT_PRO_TARIFF_CATALOG } from '../config/checkoutProTariffCatalog';

export const COLLECTION_METHODS = Object.freeze({ TRANSFER: 'manual_transfer', MERCADO_PAGO: 'mercadopago' });
export const getEstimateMethod = (settings = {}) => Object.values(COLLECTION_METHODS).includes(settings.pricing_estimate_method)
  ? settings.pricing_estimate_method
  : settings.payment_methods?.mercado_pago?.enabled ? COLLECTION_METHODS.MERCADO_PAGO : COLLECTION_METHODS.TRANSFER;
export const resolveTicketQuantities = (tickets, capacity) => tickets.map((ticket) => (
  tickets.length === 1 && ticket.active !== false && (ticket.quantity == null || String(ticket.quantity).trim() === '')
    ? { ...ticket, quantity: String(capacity || '') } : ticket
));
export const validCommission = (value) => value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100;
export function quoteEventTicket(ticket, { feePercent, collectionMethod = COLLECTION_METHODS.TRANSFER, currency = 'ARS', tariffCatalog } = {}) {
  const direct = collectionMethod === COLLECTION_METHODS.MERCADO_PAGO;
  const catalog = tariffCatalog?.options?.length ? tariffCatalog : CHECKOUT_PRO_TARIFF_CATALOG;
  const period = catalog.options.find((option) => option.id === (ticket.payout_period || '10-days')) || catalog.options[0];
  const rate = ticket.estimated_rate == null || ticket.estimated_rate === '' ? period?.ratePercent : Number(ticket.estimated_rate);
  const feeKnown = validCommission(feePercent);
  const rateKnown = !direct || (rate != null && rate !== '' && Number.isFinite(Number(rate)) && Number(rate) >= 0 && Number(rate) <= 100);
  try {
    const quote = estimateTicketPrice({ baseAmount: ticket.price === '' ? 0 : ticket.price, currency, feePercent: feeKnown ? feePercent : 0,
      pricingMode: direct ? ticket.pricing_mode || PRICE_MODES.FINAL : PRICE_MODES.FINAL,
      mpRatePercent: direct && rateKnown ? rate : 0, vatPercent: direct ? catalog.vatPercent : 0 });
    return { quote, feeKnown, buyerKnown: feeKnown || !direct || (ticket.pricing_mode || PRICE_MODES.FINAL) === PRICE_MODES.FINAL,
      processingKnown: rateKnown && quote.vatKnown, netKnown: feeKnown && rateKnown && quote.vatKnown, error: null };
  } catch (error) { return { quote: null, feeKnown, buyerKnown: false, processingKnown: false, netKnown: false, error: error.message }; }
}
export function estimateEventTotals(tickets, options) {
  return tickets.filter((ticket) => ticket.active !== false).reduce((total, ticket) => {
    const quantity = Number(ticket.quantity);
    const countKnown = ticket.quantity !== '' && ticket.quantity != null && Number.isSafeInteger(quantity) && quantity >= 0;
    const count = countKnown ? Math.max(0, quantity - (Number(ticket.soldCount) || 0)) : 0;
    const result = quoteEventTicket(ticket, options);
    total.count += count;
    total.grossKnown &&= countKnown && result.buyerKnown;
    total.feeKnown &&= countKnown && result.feeKnown && Boolean(result.quote);
    total.processingKnown &&= countKnown && result.processingKnown;
    total.netKnown &&= countKnown && result.netKnown;
    if (result.quote) {
      total.gross += result.quote.buyerTotal * count;
      total.fee += result.quote.platformFee * count;
      total.processing += (result.quote.mpCost + (result.quote.mpVat || 0)) * count;
      total.net += (result.quote.organizerNet || 0) * count;
    }
    return total;
  }, { count: 0, gross: 0, fee: 0, processing: 0, net: 0, grossKnown: true, feeKnown: true, processingKnown: true, netKnown: true });
}
