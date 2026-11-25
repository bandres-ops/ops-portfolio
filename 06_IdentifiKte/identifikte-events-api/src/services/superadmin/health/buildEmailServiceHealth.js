const buildEmailServiceHealth = ({ emailAvailable, emailFailures, email }) => ({
  operational: emailAvailable && emailFailures === 0,
  observable: emailAvailable,
  detail: !emailAvailable
    ? 'No se pudo consultar el registro de entregas'
    : emailFailures
    ? `${emailFailures} correo${emailFailures === 1 ? '' : 's'} fallido${
        emailFailures === 1 ? '' : 's'
      } en 24 h`
    : 'Sin errores de envío en las últimas 24 h',
  failedLast24h: emailFailures,
  lastSentAt: email.last_sent_at || null,
});
module.exports = { buildEmailServiceHealth };
