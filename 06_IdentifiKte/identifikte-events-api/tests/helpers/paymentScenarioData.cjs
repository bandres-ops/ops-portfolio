const createPaymentScenarioData = async ({ scenario, fixedTime }) => {
  const event = {
    id: 'event-1',
    organization_id: 'org-1',
    name: 'Evento',
    slug: 'evento',
    price: scenario === 'free' ? 0 : 100,
    currency: 'ARS',
    capacity: 50,
    occupied_spots: 0,
    end_date: '2027-01-01T00:00:00Z',
    status: 'active',
    settings: { allow_offline_payments: scenario === 'manual' },
  };
  const registration = {
    id: 'registration-1',
    event_id: event.id,
    organization_id: event.organization_id,
    participant_profile_id: 'profile-1',
    full_name: 'Participante',
    email: 'participant@example.test',
    phone: '555',
    ticket_type: 'General',
    ticket_price: event.price,
    buyer_total: event.price,
    base_amount: event.price,
    identifikte_fee_amount: 0,
    currency: 'ARS',
    additional_data: {},
    payment_status: ['already_paid', 'partial', 'full', 'unknown_refund', 'paid_pending'].includes(scenario)
      ? 'paid'
      : scenario === 'terminal'
      ? 'refunded'
      : 'pending',
    qr_code: ['already_paid', 'partial', 'full', 'unknown_refund', 'paid_pending', 'terminal'].includes(
      scenario
    )
      ? 'historical-qr'
      : null,
    paid_at: null,
    created_at: fixedTime,
  };
  const payment = {
    id: 'payment-1',
    status:
      scenario === 'terminal'
        ? 'approved'
        : ['partial', 'full', 'unknown_refund'].includes(scenario)
        ? 'refunded'
        : scenario === 'paid_pending'
        ? 'pending'
        : scenario === 'negative'
        ? 'charged_back'
        : 'approved',
    collector_id: scenario === 'wrong_seller' ? 'other-seller' : 'seller-1',
    external_reference: ['wallet', 'wallet_refund', 'wallet_missing'].includes(scenario)
      ? 'WALLET_wallet-tx-1'
      : registration.id,
    metadata: {},
    transaction_amount: 100,
    currency_id: 'ARS',
  };
  return { event, registration, payment };
};
module.exports = { createPaymentScenarioData };
