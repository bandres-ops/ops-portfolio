// Versioned public reference; update this snapshot only with an official source change.
export const CHECKOUT_PRO_TARIFF_CATALOG = Object.freeze({
  version: 'ar-online-checkout-reference-2026-10-19',
  validFrom: '2026-10-19',
  source: 'https://www.mercadopago.com.ar/herramientas-para-vender/check-out',
  sourceName: 'Mercado Pago Argentina · costos para cobrar con Checkout',
  vatPercent: 21,
  options: [
    { id: '35-days', label: '35 días', ratePercent: 1.49 },
    { id: '18-days', label: '18 días', ratePercent: 3.39 },
    { id: '10-days', label: '10 días', ratePercent: 4.39 },
    { id: 'instant', label: 'Al instante', ratePercent: 6.29 },
  ],
});
