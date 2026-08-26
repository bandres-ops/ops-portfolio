const SYSTEM_ALERT_TYPES = Object.freeze({
  EMAIL_OPERATIONS_DEGRADED: Object.freeze({
    type: 'EMAIL_OPERATIONS_DEGRADED',
    severity: 'WARNING',
    title: 'Operaciones de email degradadas',
    message: 'La cola de emails operativos de este evento está acumulada. La entrega puede demorarse.',
    recoveryMessage: 'La cola de emails operativos de este evento volvió a niveles normales.',
    sourceSignal: 'email_jobs_operational_backlog',
  }),
});

module.exports = { SYSTEM_ALERT_TYPES };
