/**
 * Canonical business meanings for registration and financial metrics.
 *
 * The current schema has no Order or Ticket table: one registration represents
 * one event participation/ticket record. These helpers keep that limitation
 * explicit instead of manufacturing a new entity in reporting code.
 */
const PAID_STATUS = 'paid';
const FINANCIALLY_PAID_STATUSES = Object.freeze(['paid', 'manual_approved']);

const METRIC_DEFINITIONS = Object.freeze({
  registration: 'Una fila de registrations representa la inscripción/participación de una persona en un evento y, en el modelo actual, también su ticket.',
  ticket: 'El ticket actual es la unidad vendible representada por una registration; no existe una entidad Ticket independiente.',
  sold: 'Una registration con payment_status=paid y buyer_total (o ticket_price histórico) mayor que cero.',
  paid: 'Una registration cobrada: payment_status=paid o una aprobación manual histórica; puede incluir una cortesía de importe cero.',
  attendee: 'La persona asociada a una registration; el modelo actual no tiene una tabla Attendee independiente.',
  checkIn: 'Una registration con checked_in=true, respaldada por el registro de scanner cuando corresponde.',
  buyerTotal: 'El total cobrado al comprador, incluyendo la comisión de IdentifiKTe cuando está disponible.',
  grossTicketValue: 'El valor base de la entrada después de descuentos/add-ons y antes de la comisión de IdentifiKTe.',
  identifiKteRevenue: 'La comisión de plataforma registrada o derivada de buyer_total menos base_amount; nunca incluye una processor fee no informada por el proveedor.',
});

const paidRegistration = (alias = 'r') => `${alias}.payment_status IN (${FINANCIALLY_PAID_STATUSES.map((status) => `'${status}'`).join(', ')})`;
const transferReceiptEvidence = (registrationAlias = 'r', eventAlias = null) => {
  const explicitReceiptData = `COALESCE(${registrationAlias}.additional_data, '{}'::jsonb)::text ~* '(comprobante|receipt|payment[_-]?proof|proof|voucher|transferencia|transfer)'`;
  const uploadedFile = `COALESCE(${registrationAlias}.additional_data, '{}'::jsonb)::text ~* '(/uploads/|upload[-_]|\\.(pdf|png|jpe?g|webp)("|$))'`;
  const receiptFieldInEventSchema = eventAlias
    ? `COALESCE(${eventAlias}.registration_form_schema::text, '') ~* '(comprobante|receipt|payment[_-]?proof|proof|voucher|transferencia|transfer)'`
    : 'FALSE';

  return `(${explicitReceiptData} OR (${uploadedFile} AND ${receiptFieldInEventSchema}))`;
};

const registrationSource = (alias = 'r', eventAlias = null) => `CASE
  WHEN LOWER(COALESCE(${alias}.registration_source, '')) = 'complimentary'
    OR LOWER(COALESCE(${alias}.payment_method, '')) IN ('complimentary', 'press', 'invitation')
    OR (LOWER(COALESCE(${alias}.payment_provider, '')) = 'manual' AND COALESCE(${alias}.buyer_total, ${alias}.ticket_price, 0) = 0)
    THEN 'complimentary'
  WHEN LOWER(COALESCE(${alias}.registration_source, '')) = 'manual' OR LOWER(COALESCE(${alias}.payment_provider, '')) = 'manual'
    THEN 'manual'
  WHEN LOWER(COALESCE(${alias}.payment_method, '')) IN ('bank_transfer', 'transfer', 'transferencia', 'bank transfer')
    OR LOWER(COALESCE(${alias}.registration_source, '')) IN ('bank_transfer', 'transfer', 'transferencia')
    OR LOWER(COALESCE(${alias}.payment_provider, '')) IN ('bank_transfer', 'transfer', 'transferencia')
    OR ${transferReceiptEvidence(alias, eventAlias)}
    THEN 'bank_transfer'
  WHEN LOWER(COALESCE(${alias}.registration_source, '')) = 'provider'
    OR (LOWER(COALESCE(${alias}.payment_provider, '')) = 'mercadopago' AND (${alias}.provider_payment_id IS NOT NULL OR ${alias}.provider_preference_id IS NOT NULL))
    THEN 'provider'
  ELSE 'unknown'
END`;

// A sold ticket is a paid registration with a positive buyer charge. A free
// registration can be paid in the workflow but is not a sold ticket.
const soldTicket = (alias = 'r') => `${paidRegistration(alias)} AND COALESCE(${alias}.buyer_total, ${alias}.ticket_price, 0) > 0`;
const providerSale = (alias = 'r', eventAlias = null) => `${soldTicket(alias)} AND ${registrationSource(alias, eventAlias)} = 'provider'`;
// "Origen de entradas" counts valid issued entries, not just positive-price
// sales. This keeps historical manual and transfer registrations visible even
// when their legacy monetary fields were not populated.
const manualSale = (alias = 'r', eventAlias = null) => `${paidRegistration(alias)} AND ${registrationSource(alias, eventAlias)} = 'manual'`;
const bankTransferSale = (alias = 'r', eventAlias = null) => `${paidRegistration(alias)} AND ${registrationSource(alias, eventAlias)} = 'bank_transfer'`;
const complimentaryRegistration = (alias = 'r', eventAlias = null) => `${paidRegistration(alias)} AND ${registrationSource(alias, eventAlias)} = 'complimentary'`;

const grossTicketValue = (alias = 'r') => `COALESCE(${alias}.base_amount, ${alias}.ticket_price, 0)`;
const buyerTotal = (alias = 'r') => `COALESCE(${alias}.buyer_total, ${alias}.ticket_price, 0)`;
// An operator-created registration uses the amount entered in the manual form.
// Legacy rows can have an empty base_amount, so buyer_total is the durable source.
const reportableRegistrationValue = (alias = 'r', eventAlias = null) => `CASE
  WHEN ${registrationSource(alias, eventAlias)} = 'manual' THEN ${buyerTotal(alias)}
  ELSE ${grossTicketValue(alias)}
END`;
const identifiKteRevenue = (alias = 'r') => `COALESCE(
  ${alias}.identifikte_fee_amount,
  CASE WHEN ${alias}.base_amount IS NOT NULL
    THEN ${buyerTotal(alias)} - ${alias}.base_amount
    ELSE NULL
  END,
  ${buyerTotal(alias)} * COALESCE(${alias}.identifikte_fee_percent, 8) / 100,
  0
)`;

const calculateRegistrationMetrics = (registration = {}) => {
  const paid = FINANCIALLY_PAID_STATUSES.includes(registration.payment_status);
  const buyer = Number(registration.buyer_total ?? registration.ticket_price ?? 0);
  const base = Number(registration.base_amount ?? registration.ticket_price ?? 0);
  const fee = Number(
    registration.identifikte_fee_amount
      ?? (registration.buyer_total != null && registration.base_amount != null
        ? buyer - base
        : buyer * Number(registration.identifikte_fee_percent ?? 8) / 100)
  );

  return {
    paidRegistration: paid,
    soldTicket: paid && buyer > 0,
    checkIn: registration.checked_in === true,
    grossTicketValue: paid ? base : 0,
    buyerTotal: paid ? buyer : 0,
    identifiKteRevenue: paid ? fee : 0,
  };
};

module.exports = {
  PAID_STATUS,
  FINANCIALLY_PAID_STATUSES,
  METRIC_DEFINITIONS,
  paidRegistration,
  registrationSource,
  transferReceiptEvidence,
  soldTicket,
  providerSale,
  manualSale,
  bankTransferSale,
  complimentaryRegistration,
  grossTicketValue,
  buyerTotal,
  reportableRegistrationValue,
  identifiKteRevenue,
  calculateRegistrationMetrics,
};
