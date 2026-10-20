const CHECKOUT_PRO_TARIFF_CATALOG = Object.freeze({
  version: 'ar-online-checkout-reference-2026-10-19',
  validFrom: '2026-10-19',
  source: 'https://www.mercadopago.com.ar/herramientas-para-vender/check-out',
  sourceName: 'Mercado Pago Argentina · costos para cobrar con Checkout',
  vatPercent: 21,
  options: Object.freeze([
    Object.freeze({ id: '35-days', label: '35 días', ratePercent: 1.49 }),
    Object.freeze({ id: '18-days', label: '18 días', ratePercent: 3.39 }),
    Object.freeze({ id: '10-days', label: '10 días', ratePercent: 4.39 }),
    Object.freeze({ id: 'instant', label: 'Al instante', ratePercent: 6.29 }),
  ]),
});

module.exports = { CHECKOUT_PRO_TARIFF_CATALOG };
