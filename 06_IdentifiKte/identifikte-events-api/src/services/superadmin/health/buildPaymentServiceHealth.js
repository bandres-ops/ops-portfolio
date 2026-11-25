const buildPaymentServiceHealth = ({ paymentsAvailable, paymentFailures }) => ({
  operational: paymentsAvailable && paymentFailures === 0,
  observable: paymentsAvailable,
  detail: !paymentsAvailable
    ? 'No se pudo consultar el registro de cobros'
    : paymentFailures
    ? `${paymentFailures} pago${paymentFailures === 1 ? '' : 's'} fallido${
        paymentFailures === 1 ? '' : 's'
      } en 24 h`
    : 'Sin fallos de cobro en las últimas 24 h',
  failedLast24h: paymentFailures,
});
module.exports = { buildPaymentServiceHealth };
