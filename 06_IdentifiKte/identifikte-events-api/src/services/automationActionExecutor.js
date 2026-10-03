const db = require('../config/database');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { paidRegistration, soldTicket, manualSale, complimentaryRegistration, grossTicketValue, buyerTotal } = require('./metricsDefinitions');
const { createIncident } = require('./incidentService');
const { resolveRecipients } = require('./automationRecipients');
const { getDeliveryMaterial } = require('./webhookEndpointService');

const skip = (code, reason) => ({ status: 'skipped', code, reason });
const actionKey = (execution, suffix = '') => `automation:${execution.id}:${execution.action_id || 'action-0'}${suffix ? `:${suffix}` : ''}`;
const getRegistrationId = (reference) => {
  try {
    const parsed = JSON.parse(reference || '{}');
    if (parsed.registrationId) return String(parsed.registrationId);
  } catch { /* legacy references are handled below */ }
  return String(reference || '').match(/registration:([^:]+)/)?.[1] || null;
};
const buildEvent = (row) => ({ id: row.event_id || row.id, name: row.event_name || row.name, start_date: row.start_date, end_date: row.end_date, location: row.location, status: row.event_status || row.status, organization_id: row.event_organization_id || row.organization_id });

const loadRegistration = async (client, execution) => {
  const registrationId = getRegistrationId(execution.trigger_reference);
  if (!registrationId) return null;
  const result = await client.query(`
    SELECT r.*, e.id AS event_id, e.name AS event_name, e.start_date, e.end_date, e.location,
           e.status AS event_status, e.organization_id AS event_organization_id
      FROM registrations_base r JOIN events_base e ON e.id = r.event_id AND e.organization_id = r.organization_id
     WHERE r.id = $1 AND r.organization_id = $2 AND r.deleted_at IS NULL AND e.deleted_at IS NULL LIMIT 1`,
  [registrationId, execution.organization_id]);
  return result.rows[0] || null;
};

const enqueueCommunication = async (client, execution, recipientEmail, payload, suffix) => enqueueEmailJob({
  client, jobType: EMAIL_JOB_TYPES.AUTOMATION_COMMUNICATION, recipientEmail,
  organizationId: execution.organization_id, payload: { ...payload, recipientEmail },
  correlationId: `automation:${execution.id}`,
  idempotencyKey: `automation-email:${execution.id}:${execution.action_id && execution.action_id !== 'action-0' ? `${execution.action_id}:` : ''}${String(recipientEmail).trim().toLowerCase()}:${payload.template}:${suffix || ''}`,
});

const buildSummary = async (client, eventId, organizationId) => {
  const result = await client.query(`
    SELECT e.id, e.name, e.start_date, e.end_date, e.status, e.organization_id,
      COUNT(r.id) FILTER (WHERE ${paidRegistration('r')}) AS entries_issued,
      COUNT(r.id) FILTER (WHERE ${soldTicket('r')}) AS paid_entries,
      COUNT(r.id) FILTER (WHERE ${manualSale('r')}) AS manual_entries,
      COUNT(r.id) FILTER (WHERE ${complimentaryRegistration('r')}) AS complimentary_entries,
      COUNT(r.id) FILTER (WHERE ${paidRegistration('r')} AND r.checked_in = TRUE) AS check_ins,
      COUNT(r.id) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS pending,
      COUNT(r.id) FILTER (WHERE r.payment_status = 'refunded') AS refunds,
      COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
      COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue,
      COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_ticket
      FROM events_base e LEFT JOIN registrations_base r
        ON r.event_id = e.id AND r.organization_id = e.organization_id AND r.deleted_at IS NULL
     WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL
     GROUP BY e.id, COALESCE(NULLIF(r.currency, ''), 'ARS')`, [eventId, organizationId]);
  const rows = result.rows;
  const row = rows[0];
  if (!row) return null;
  const totalsByCurrency = rows.map((item) => ({ currency: String(item.currency || 'ARS').toUpperCase(), revenue: Number(item.revenue || 0), averageTicket: Number(item.average_ticket || 0) }));
  const mixedCurrencies = totalsByCurrency.length > 1;
  const numeric = { entriesIssued: rows.reduce((sum, item) => sum + Number(item.entries_issued || 0), 0), paidEntries: rows.reduce((sum, item) => sum + Number(item.paid_entries || 0), 0), manualEntries: rows.reduce((sum, item) => sum + Number(item.manual_entries || 0), 0), complimentaryEntries: rows.reduce((sum, item) => sum + Number(item.complimentary_entries || 0), 0), checkIns: rows.reduce((sum, item) => sum + Number(item.check_ins || 0), 0), pending: rows.reduce((sum, item) => sum + Number(item.pending || 0), 0), refunds: rows.reduce((sum, item) => sum + Number(item.refunds || 0), 0), revenue: mixedCurrencies ? null : (totalsByCurrency[0]?.revenue || 0), averageTicket: mixedCurrencies ? null : (totalsByCurrency[0]?.averageTicket || 0), currency: mixedCurrencies ? null : (totalsByCurrency[0]?.currency || null), mixedCurrencies, totalsByCurrency };
  return { event: { id: row.id, name: row.name, start_date: row.start_date, end_date: row.end_date, status: row.status }, summary: numeric };
};

const parseCapacityReference = (reference) => {
  try {
    const value = JSON.parse(reference || '{}');
    return value.kind === 'capacity' ? value : null;
  } catch {
    return null;
  }
};

const capacityAlertContent = (execution, reference) => {
  const percentage = execution.trigger_type === 'CAPACITY_THRESHOLD_REACHED';
  const threshold = Number(reference?.threshold || 0);
  const currentUsage = Number(reference?.currentUsage || 0);
  const currentRemaining = Number(reference?.currentRemaining || 0);
  const severity = percentage
    ? threshold >= 100 ? 'CRITICAL' : threshold >= 90 ? 'WARNING' : 'INFO'
    : currentRemaining <= 0 ? 'CRITICAL' : threshold <= 10 ? 'WARNING' : 'INFO';
  return percentage
    ? { severity, title: `Capacidad del evento: ${Math.round(currentUsage)}%`, message: `El evento alcanzó el ${threshold}% de capacidad (${Math.max(0, Math.round(currentUsage))}% utilizado).` }
    : { severity, title: `Quedan ${Math.max(0, currentRemaining)} cupos`, message: `Al evento le quedan ${Math.max(0, currentRemaining)} cupos disponibles.` };
};

const executeCapacityAlert = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const reference = parseCapacityReference(execution.trigger_reference);
  if (!reference) return skip('INVALID_CAPACITY_REFERENCE', 'La referencia de capacidad no es válida.');
  const event = await client.query(`
    SELECT id, name, status, organization_id,
           COALESCE(NULLIF(settings->>'capacity', '')::int, 0) AS capacity,
           occupied_spots
      FROM events_base
     WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
     LIMIT 1`, [execution.event_id, execution.organization_id]);
  const row = event.rows[0];
  if (!row || ['cancelled', 'archived', 'finished'].includes(row.status) || Number(row.capacity || 0) <= 0) return skip('EVENT_NOT_ELIGIBLE', 'El evento no tiene capacidad activa para notificar.');
  const content = capacityAlertContent(execution, reference);
  const audience = execution.action_type === 'NOTIFY_ADMINS' ? 'admins' : 'organization';
  const idempotencyKey = `automation-alert:${execution.id}:${execution.action_id || 'action-0'}`;
  const inserted = await client.query(`
    INSERT INTO internal_alerts
      (organization_id, event_id, automation_execution_id, idempotency_key, source_type, source_id, audience, severity, title, message)
    VALUES ($1, $2, $3, $4, 'automation_capacity', $5, $6, $7, $8, $9)
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING
    RETURNING id`, [execution.organization_id, execution.event_id, execution.id, idempotencyKey, execution.id, audience, content.severity, content.title, content.message]);
  return { status: 'queued', alertCreated: Boolean(inserted.rows[0]), audience, eventName: row.name };
});

const executeOperationalAlert = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  let reference;
  try { reference = JSON.parse(execution.trigger_reference || '{}'); } catch { return skip('INVALID_OPERATIONAL_REFERENCE', 'La referencia operativa no es válida.'); }
  if (!['checkpoint', 'gps_lost', 'operational'].includes(reference.kind)) return skip('INVALID_OPERATIONAL_REFERENCE', 'La referencia operativa no es válida.');
  const eventResult = await client.query(`SELECT id, name, status FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`, [execution.event_id, execution.organization_id]);
  const event = eventResult.rows[0];
  if (!event || ['cancelled', 'archived', 'finished'].includes(event.status)) return skip('EVENT_NOT_ELIGIBLE', 'El evento ya no está operativo.');
  if (reference.kind === 'gps_lost' && reference.occurrenceId) {
    const tracking = await client.query(`SELECT tracking_active, loss_occurrence_id FROM staff_tracking_state WHERE organization_id = $1 AND event_id = $2 AND staff_id = $3 LIMIT 1`, [execution.organization_id, execution.event_id, reference.staffId]);
    if (!tracking.rows[0] || tracking.rows[0].tracking_active || String(tracking.rows[0].loss_occurrence_id) !== String(reference.occurrenceId)) return skip('GPS_RESTORED', 'La señal GPS ya fue restaurada o la ocurrencia cambió.');
  }
  if (reference.kind === 'operational') {
    const content = {
      'checkpoint.entered': ['Checkpoint alcanzado', `Se registró la entrada a ${reference.checkpointName || 'un checkpoint'} en ${event.name}.`, 'INFO'],
      'staff.gps_lost': ['Staff sin GPS', 'Un miembro del staff dejó de reportar una ubicación válida.', 'WARNING'],
      'staff.gps_restored': ['GPS restaurado', 'Un miembro del staff volvió a reportar una ubicación válida.', 'INFO'],
      'incident.created': ['Nuevo incidente operativo', `Se creó un incidente ${reference.severity || 'operativo'} en ${event.name}.`, reference.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING'],
      'incident.severity_changed': ['Severidad de incidente modificada', `La severidad cambió de ${reference.oldSeverity || 'anterior'} a ${reference.newSeverity || 'actual'}.`, reference.newSeverity === 'CRITICAL' ? 'CRITICAL' : 'WARNING'],
      'incident.resolved': ['Incidente resuelto', 'Un incidente operativo fue marcado como resuelto.', 'INFO'],
      'vehicle.offline': ['Vehículo sin señal', 'Un vehículo dejó de reportar ubicación.', 'WARNING'],
      'vehicle.online': ['Vehículo volvió a reportar', 'Un vehículo volvió a reportar ubicación.', 'INFO'],
      'vehicle.checkpoint_reached': ['Vehículo en checkpoint', 'Un vehículo alcanzó un checkpoint operativo.', 'INFO'],
      'vehicle.destination_reached': ['Vehículo llegó al destino', 'Un vehículo alcanzó el destino de su ruta.', 'INFO'],
      'vehicle.route_deviation': ['Desvío de ruta detectado', 'Un vehículo reportó un desvío respecto de la ruta asignada.', 'WARNING'],
      'route.progress_reached': ['Progreso de ruta alcanzado', `Una ruta alcanzó el ${reference.currentPercent || 0}% de progreso.`, 'INFO'],
    }[execution.trigger_type];
    if (!content) return skip('UNSUPPORTED_TRIGGER', 'Trigger operativo no soportado.');
    const audience = execution.action_type === 'NOTIFY_ADMINS' ? 'admins' : 'organization';
    const inserted = await client.query(`
      INSERT INTO internal_alerts (organization_id, event_id, automation_execution_id, idempotency_key, source_type, source_id, audience, severity, title, message)
      VALUES ($1, $2, $3, $4, 'automation_operations', $5, $6, $7, $8, $9)
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING id`, [execution.organization_id, execution.event_id, execution.id, `automation-alert:${execution.id}:${execution.action_id || 'action-0'}`, execution.id, audience, content[2], content[0], content[1]]);
    return { status: 'queued', alertCreated: Boolean(inserted.rows[0]), audience };
  }
  const staffResult = await client.query(`SELECT full_name FROM staff WHERE id = $1 AND event_id = $2 AND organization_id = $3 AND status = 'active' LIMIT 1`, [reference.staffId, execution.event_id, execution.organization_id]);
  const staffName = staffResult.rows[0]?.full_name || 'Staff';
  const isCheckpoint = reference.kind === 'checkpoint';
  const title = isCheckpoint ? `${staffName} alcanzó ${reference.checkpointName || 'un checkpoint'}` : 'GPS perdido';
  const message = isCheckpoint
    ? `${staffName} ingresó a ${reference.checkpointName || 'un checkpoint'} en ${event.name}.`
    : `${staffName} no reporta una ubicación válida desde hace ${reference.threshold} minutos.`;
  const severity = isCheckpoint ? 'INFO' : Number(reference.threshold) >= 15 ? 'CRITICAL' : 'WARNING';
  const audience = execution.action_type === 'NOTIFY_ADMINS' ? 'admins' : 'organization';
  const inserted = await client.query(`
    INSERT INTO internal_alerts (organization_id, event_id, automation_execution_id, idempotency_key, source_type, source_id, audience, severity, title, message)
    VALUES ($1, $2, $3, $4, 'automation_operations', $5, $6, $7, $8, $9)
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING id`, [execution.organization_id, execution.event_id, execution.id, `automation-alert:${execution.id}:${execution.action_id || 'action-0'}`, execution.id, audience, severity, title, message]);
  return { status: 'queued', alertCreated: Boolean(inserted.rows[0]), audience };
});

const parsePaymentReference = (reference) => {
  try {
    const value = JSON.parse(reference || '{}');
    return value.kind === 'payment' && ['REFUND', 'CHARGEBACK'].includes(value.transitionType) ? value : null;
  } catch {
    return null;
  }
};

const executePaymentAlert = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const reference = parsePaymentReference(execution.trigger_reference);
  if (!reference) return skip('INVALID_PAYMENT_REFERENCE', 'La referencia de pago no es válida.');
  const row = await loadRegistration(client, execution);
  if (!row || !['refunded', 'charged_back'].includes(row.payment_status)) return skip('PAYMENT_STATE_CHANGED', 'El estado financiero ya no requiere esta notificación.');
  const isChargeback = reference.transitionType === 'CHARGEBACK';
  const title = isChargeback ? 'Chargeback recibido' : 'Pago reembolsado';
  const message = isChargeback
    ? `El pago de ${row.full_name || 'un asistente'} para ${row.event_name} fue revertido. La entrada quedó invalidada por CORE.`
    : `El pago de ${row.full_name || 'un asistente'} para ${row.event_name} fue reembolsado. La entrada quedó invalidada por CORE.`;
  const inserted = await client.query(`
    INSERT INTO internal_alerts
      (organization_id, event_id, automation_execution_id, idempotency_key, source_type, source_id, audience, severity, title, message)
    VALUES ($1, $2, $3, $4, 'automation_payments', $5, $6, $7, $8, $9)
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING id`, [
    execution.organization_id, execution.event_id, execution.id,
    `automation-alert:${execution.id}:${execution.action_id || 'action-0'}`,
    reference.paymentEventId || execution.id,
    execution.action_type === 'NOTIFY_ADMINS' ? 'admins' : 'organization',
    isChargeback ? 'CRITICAL' : 'WARNING', title, message,
  ]);
  return { status: 'queued', alertCreated: Boolean(inserted.rows[0]) };
});

const executeSendEmail = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const customConfig = execution.action_config_snapshot || {};
  if (customConfig.recipients) {
    const eventResult = await client.query('SELECT id, name FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [execution.event_id, execution.organization_id]);
    if (!eventResult.rows[0]) return skip('EVENT_NOT_ELIGIBLE', 'El evento no está disponible.');
    const recipients = await resolveRecipients(client, { organizationId: execution.organization_id, eventId: execution.event_id, selectors: customConfig.recipients });
    for (const recipient of recipients) await enqueueCommunication(client, execution, recipient.email, { template: 'OPERATIONAL_ALERT', event: eventResult.rows[0], title: customConfig.title || 'Actualización operativa', message: customConfig.message || 'Hay una actualización operativa para revisar.' }, execution.action_id || 'action-0');
    return recipients.length ? { status: 'queued', queuedCount: recipients.length } : skip('RECIPIENT_MISSING_EMAIL', 'No hay destinatarios con email válido.');
  }
  if (execution.trigger_type === 'REFUND_OR_CHARGEBACK') {
    const reference = parsePaymentReference(execution.trigger_reference);
    const row = await loadRegistration(client, execution);
    const expectedStatus = reference?.transitionType === 'CHARGEBACK' ? 'charged_back' : 'refunded';
    if (!reference) return skip('INVALID_PAYMENT_REFERENCE', 'La referencia de pago no es válida.');
    if (!row || row.payment_status !== expectedStatus) return skip('PAYMENT_STATE_CHANGED', 'El estado financiero ya no requiere esta notificación.');
    if (!row.email) return skip('RECIPIENT_MISSING_EMAIL', 'La inscripción no tiene email.');
    await enqueueCommunication(client, execution, row.email, { template: 'REFUND_OR_CHARGEBACK', registration: row, event: buildEvent(row), transitionType: reference.transitionType, amount: reference.amount }, row.id);
    return { status: 'queued', queuedCount: 1 };
  }
  if (execution.trigger_type === 'PAYMENT_PENDING_TOO_LONG') {
    const row = await loadRegistration(client, execution);
    const source = row?.registration_source || row?.payment_provider || 'provider';
    if (!row || row.event_status !== 'active' || row.payment_status !== 'pending' || Number(row.buyer_total ?? row.ticket_price ?? 0) <= 0 || ['manual', 'complimentary'].includes(source)) return skip('PAYMENT_ALREADY_RESOLVED', 'El pago ya no está pendiente o no requiere pago.');
    if (!row.email) return skip('RECIPIENT_MISSING_EMAIL', 'La inscripción no tiene email.');
    await enqueueCommunication(client, execution, row.email, { template: 'PAYMENT_PENDING_TOO_LONG', registration: row, event: buildEvent(row) }, row.id);
    return { status: 'queued', queuedCount: 1 };
  }
  if (execution.trigger_type === 'EVENT_STARTS_IN') {
    const row = await loadRegistration(client, execution);
    if (!row || row.event_status === 'cancelled' || row.event_status === 'archived' || new Date(row.start_date).getTime() <= Date.now() || row.payment_status !== 'paid' || !row.qr_code) return skip('EVENT_NOT_ELIGIBLE', 'El evento o la entrada ya no es elegible.');
    if (!row.email) return skip('RECIPIENT_MISSING_EMAIL', 'La inscripción no tiene email.');
    await enqueueCommunication(client, execution, row.email, { template: 'EVENT_STARTS_IN', registration: row, event: buildEvent(row) }, row.id);
    return { status: 'queued', queuedCount: 1 };
  }
  if (execution.trigger_type === 'EVENT_FINISHED') {
    const report = await buildSummary(client, execution.event_id, execution.organization_id);
    if (!report || ['cancelled', 'archived'].includes(report.event.status) || !report.event.end_date || new Date(report.event.end_date).getTime() > Date.now()) return skip('EVENT_NOT_FINISHED', 'El evento todavía no finalizó o fue cancelado.');
    const recipients = await client.query(`SELECT id, email FROM users WHERE organization_id = $1 AND status = 'active' AND role IN ('owner', 'admin') AND email IS NOT NULL ORDER BY role, email`, [execution.organization_id]);
    let queuedCount = 0;
    for (const recipient of recipients.rows) {
      await enqueueCommunication(client, execution, recipient.email, { template: 'EVENT_FINISHED', event: report.event, summary: report.summary }, recipient.id);
      queuedCount += 1;
    }
    return queuedCount ? { status: 'queued', queuedCount } : skip('RECIPIENT_MISSING_EMAIL', 'No hay owner/admin con email válido.');
  }
  return skip('UNSUPPORTED_TRIGGER', 'Trigger de comunicación no soportado.');
});

const executeOperationalEmail = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const eventResult = await client.query('SELECT id, name FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [execution.event_id, execution.organization_id]);
  if (!eventResult.rows[0]) return skip('EVENT_NOT_ELIGIBLE', 'El evento no está disponible.');
  const config = execution.action_config_snapshot || {};
  const recipients = config.recipients ? await resolveRecipients(client, { organizationId: execution.organization_id, eventId: execution.event_id, selectors: config.recipients }) : (await client.query("SELECT email FROM users WHERE organization_id = $1 AND status = 'active' AND role IN ('owner', 'admin') AND email IS NOT NULL", [execution.organization_id])).rows;
  for (const recipient of recipients) await enqueueCommunication(client, execution, recipient.email || recipient, { template: 'OPERATIONAL_ALERT', event: eventResult.rows[0], title: config.title || 'Actualización operativa', message: config.message || 'Hay una actualización operativa para revisar.' }, execution.action_id || 'action-0');
  return recipients.length ? { status: 'queued', queuedCount: recipients.length } : skip('RECIPIENT_MISSING_EMAIL', 'No hay destinatarios con email válido.');
});

const executeInternalNotification = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const config = execution.action_config_snapshot || {};
  if (config.recipients) {
    const recipients = await resolveRecipients(client, { organizationId: execution.organization_id, eventId: execution.event_id, selectors: config.recipients });
    let created = 0;
    for (const recipient of recipients.filter((item) => item.staffId || item.userId)) {
      const result = await client.query(`INSERT INTO internal_notifications (organization_id, event_id, automation_execution_id, action_id, recipient_staff_id, recipient_user_id, title, message) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (organization_id, automation_execution_id, action_id, recipient_staff_id, recipient_user_id) DO NOTHING RETURNING id`, [execution.organization_id, execution.event_id, execution.id, execution.action_id || 'action-0', recipient.staffId, recipient.userId, config.title, config.message]);
      created += result.rowCount;
    }
    return { status: 'queued', notificationCreated: created };
  }
  const target = config.target || 'EVENT_ADMINS';
  if (!['EVENT_ADMINS', 'EVENT_STAFF'].includes(target)) return skip('INVALID_NOTIFICATION_TARGET', 'El destinatario de la notificación no es válido.');
  const recipients = target === 'EVENT_ADMINS'
    ? await client.query("SELECT id AS user_id, NULL::uuid AS staff_id FROM users WHERE organization_id = $1 AND status = 'active' AND role IN ('owner', 'admin')", [execution.organization_id])
    : await client.query("SELECT user_id, id AS staff_id FROM staff WHERE organization_id = $1 AND event_id = $2 AND status = 'active'", [execution.organization_id, execution.event_id]);
  let created = 0;
  for (const recipient of recipients.rows) {
    const result = await client.query(`INSERT INTO internal_notifications
      (organization_id, event_id, automation_execution_id, action_id, recipient_staff_id, recipient_user_id, title, message)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (organization_id, automation_execution_id, action_id, recipient_staff_id, recipient_user_id) DO NOTHING RETURNING id`, [execution.organization_id, execution.event_id, execution.id, execution.action_id || 'action-0', recipient.staff_id, recipient.user_id, config.title, config.message]);
    created += result.rowCount;
  }
  return { status: 'queued', notificationCreated: created };
});

const executeNotifyCoordinators = async (execution) => executeInternalNotification({ ...execution, action_config_snapshot: { ...(execution.action_config_snapshot || {}), target: 'EVENT_STAFF' } });

const executeCreateIncident = async (execution) => {
  const config = execution.action_config_snapshot || {};
  return createIncident({
    organizationId: execution.organization_id, eventId: execution.event_id, actorId: null,
    idempotencyKey: `automation:${execution.id}:${execution.action_id || 'action-0'}`,
    input: { type: config.type, severity: config.severity, title: config.title, description: config.description || '' },
    automationContext: { origin: 'AUTOMATION', automationExecutionId: execution.id, actionId: execution.action_id || 'action-0', correlationId: execution.correlation_id || execution.correlationId, causationId: execution.id, rootOccurrenceId: execution.root_occurrence_id || execution.rootOccurrenceId, automationDepth: Number(execution.automation_depth ?? execution.automationDepth ?? 0) + 1 },
  }).then((incident) => ({ status: 'queued', incidentId: incident.id }));
};

const executeSingleAutomationAction = async (execution) => {
  if (execution.action_type === 'SEND_WEBHOOK') return executeSendWebhook(execution);
  if (['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'].includes(execution.action_type)
    && ['CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD'].includes(execution.trigger_type)) {
    return executeCapacityAlert(execution);
  }
  if (['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'].includes(execution.action_type)
    && ['CHECKPOINT_REACHED', 'STAFF_GPS_LOST', 'checkpoint.entered', 'staff.gps_lost', 'staff.gps_restored', 'incident.created', 'incident.severity_changed', 'incident.resolved', 'vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation', 'route.progress_reached'].includes(execution.trigger_type)) {
    return executeOperationalAlert(execution);
  }
  if (['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'].includes(execution.action_type)
    && execution.trigger_type === 'REFUND_OR_CHARGEBACK') {
    return executePaymentAlert(execution);
  }
  if (execution.action_type !== 'SEND_EMAIL') {
    const error = new Error('Action not supported'); error.code = 'AUTOMATION_ACTION_NOT_ACTIVE'; error.retryable = false; throw error;
  }
  return ['REFUND_OR_CHARGEBACK', 'PAYMENT_PENDING_TOO_LONG', 'EVENT_STARTS_IN', 'EVENT_FINISHED'].includes(execution.trigger_type)
    ? executeSendEmail(execution)
    : executeOperationalEmail(execution);
};

const executeSendWebhook = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const config = execution.action_config_snapshot || {};
  const endpoint = await getDeliveryMaterial({ organizationId: execution.organization_id, id: config.webhookEndpointId, client });
  if (!endpoint.enabled) return skip('WEBHOOK_DISABLED', 'El endpoint webhook está desactivado.');
  const eventPayload = { id: `automation_${execution.id}`, type: 'automation.triggered', version: '1', created_at: new Date().toISOString(), organization_id: execution.organization_id, data: { event_id: execution.event_id, trigger_type: execution.trigger_type, trigger_reference: execution.trigger_reference, automation_execution_id: execution.id, action_id: execution.action_id || 'action-0' } };
  const event = await client.query(`INSERT INTO outbound_webhook_events (organization_id, event_type, payload_version, payload, occurrence_key, occurred_at) VALUES ($1, 'automation.triggered', '1', $2::jsonb, $3, NOW()) ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [execution.organization_id, JSON.stringify(eventPayload), `automation:${execution.id}:${execution.action_id || 'action-0'}`]);
  if (!event.rows[0]) return { status: 'queued', deliveryCreated: false };
  const delivery = await client.query(`INSERT INTO webhook_deliveries (organization_id, webhook_event_id, webhook_endpoint_id, event_type, payload_version, payload, target_url, secret_encrypted_snapshot) VALUES ($1,$2,$3,'automation.triggered','1',$4::jsonb,$5,$6) ON CONFLICT (webhook_event_id, webhook_endpoint_id) DO NOTHING RETURNING id`, [execution.organization_id, event.rows[0].id, endpoint.id, JSON.stringify(eventPayload), endpoint.url, endpoint.secret_encrypted]);
  return { status: 'queued', deliveryCreated: Boolean(delivery.rows[0]), webhookEventId: event.rows[0].id };
});

const getActions = (execution) => Array.isArray(execution.action_config_snapshot?.actions)
  ? execution.action_config_snapshot.actions
  : [{ id: 'action-0', type: execution.action_type, config: execution.action_config_snapshot || {} }];

const claimActionExecution = async (execution, action, position, workerId = 'automation-worker', visibilityTimeoutMs = 15 * 60 * 1000) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const result = await client.query(`INSERT INTO automation_action_executions
    (organization_id, event_id, automation_execution_id, action_id, position, action_type, idempotency_key, status, attempt, locked_at, locked_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,'RUNNING',1,NOW(),$8)
    ON CONFLICT (automation_execution_id, action_id) DO UPDATE
      SET status = 'RUNNING', attempt = automation_action_executions.attempt + 1, started_at = NOW(), locked_at = NOW(), locked_by = $8, updated_at = NOW()
      WHERE automation_action_executions.status = 'FAILED_RETRYABLE'
        OR (automation_action_executions.status = 'RUNNING' AND (automation_action_executions.locked_at IS NULL OR automation_action_executions.locked_at < $9))
    RETURNING status`, [execution.organization_id, execution.event_id, execution.id, action.id, position, action.type, `automation:${execution.id}:${action.id}`, workerId, new Date(Date.now() - visibilityTimeoutMs)]);
  if (result.rows[0]) return result.rows[0].status;
  const existing = await client.query(`SELECT status, locked_at FROM automation_action_executions
    WHERE automation_execution_id = $1 AND action_id = $2 LIMIT 1`, [execution.id, action.id]);
  return existing.rows[0]?.status || 'SUCCEEDED';
});

const finishActionExecution = async (execution, action, status, result, error) => db.withTenantTransaction(execution.organization_id, (client) => client.query(`UPDATE automation_action_executions
  SET status = $4, result_metadata = $5::jsonb, error_code = $7, error_message_safe = $6, locked_at = NULL, locked_by = NULL, next_retry_at = CASE WHEN $4 = 'FAILED_RETRYABLE' THEN NOW() + INTERVAL '1 minute' ELSE NULL END, completed_at = CASE WHEN $4 IN ('SUCCEEDED','SKIPPED','FAILED_PERMANENT') THEN NOW() ELSE NULL END, updated_at = NOW()
  WHERE automation_execution_id = $1 AND action_id = $2 AND organization_id = $3 AND status = 'RUNNING' AND ($8::text IS NULL OR locked_by = $8)`, [execution.id, action.id, execution.organization_id, status, JSON.stringify(result || {}), error ? String(error.safeMessage || error.message || 'No se pudo ejecutar la acción').slice(0, 500) : null, error?.code || null, execution.locked_by || null]));

const executeAutomationAction = async (execution, { actionOnly = null, positionOverride = null, beforeAction = null } = {}) => {
  const actions = actionOnly ? [actionOnly] : getActions(execution);
  const results = [];
  for (const [position, action] of actions.entries()) {
    const actionExecution = { ...execution, action_id: action.id, action_type: action.type, action_config_snapshot: action.config || {} };
    if (beforeAction && !(await beforeAction({ execution: actionExecution, action, position }))) {
      return { status: 'skipped', code: 'ENTITLEMENT_LOST', reason: 'La automatización ya no está habilitada para esta organización.' };
    }
    const claimed = await claimActionExecution(execution, action, positionOverride ?? position, execution.locked_by || 'automation-worker');
    if (['SUCCEEDED', 'SKIPPED', 'FAILED_PERMANENT'].includes(claimed)) continue;
    try {
      const result = action.type === 'NOTIFY_COORDINATORS' ? await executeNotifyCoordinators(actionExecution)
        : action.type === 'CREATE_INTERNAL_NOTIFICATION' ? await executeInternalNotification(actionExecution)
          : action.type === 'CREATE_INCIDENT' ? await executeCreateIncident(actionExecution)
            : await executeSingleAutomationAction(actionExecution);
      await finishActionExecution(execution, action, result?.status === 'skipped' ? 'SKIPPED' : 'SUCCEEDED', result);
      results.push(result);
    } catch (error) {
      error.actionId = action.id;
      await finishActionExecution(execution, action, error.retryable === false ? 'FAILED_PERMANENT' : 'FAILED_RETRYABLE', null, error);
      throw error;
    }
  }
  return { status: 'queued', actions: results };
};

module.exports = { executeAutomationAction, executeSendEmail, executeCapacityAlert, executeOperationalAlert, executePaymentAlert, buildSummary, executeInternalNotification, executeCreateIncident, executeSendWebhook };
