const { buildPaymentServiceHealth } = require('./buildPaymentServiceHealth.js');
const { buildEmailServiceHealth } = require('./buildEmailServiceHealth.js');
const buildPlatformServicesHealth = ({ databaseCheck, emailCheck, paymentCheck, startedAt }) => {
  const databaseAvailable = databaseCheck.status === 'fulfilled' && databaseCheck.value.rowCount === 1;
  const emailAvailable = emailCheck.status === 'fulfilled';
  const paymentsAvailable = paymentCheck.status === 'fulfilled';
  const email = emailAvailable ? emailCheck.value.rows[0] || {} : {};
  const payments = paymentsAvailable ? paymentCheck.value.rows[0] || {} : {};
  const emailFailures = Number(email.failed_last_24h || 0);
  const paymentFailures = Number(payments.failed_last_24h || 0);
  const responseTimeMs = Date.now() - startedAt;
  const services = {
    platform: {
      operational: databaseAvailable,
      observable: true,
      detail: databaseAvailable ? 'Servicios centrales disponibles' : 'No se pudo validar la base de datos',
    },
    api: {
      operational: databaseAvailable && responseTimeMs < 2000,
      observable: true,
      detail: databaseAvailable
        ? `${responseTimeMs} ms de respuesta`
        : 'Respuesta parcial: base de datos no disponible',
    },
    email: buildEmailServiceHealth({ emailAvailable, emailFailures, email }),
    payments: buildPaymentServiceHealth({ paymentsAvailable, paymentFailures }),
  };
  return { services, responseTimeMs };
};
module.exports = { buildPlatformServicesHealth };
