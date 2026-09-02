const db = require('../config/database');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { observeCapacityThresholds } = require('./automationTriggerService');
const { reconcileGpsLost } = require('./operationalAutomationService');
const { reconcileStaffPresence } = require('./staffPresenceService');
const { reconcileSystemOperationalAlerts } = require('./systemOperationalAlertService');
const { reconcileVehicleOffline } = require('./vehicleTrackingService');
const { reconcileVehicleOfflineAlerts } = require('./vehicleOfflineAlertService');
const { reconcileVehicleRouteDeviations } = require('./routeDeviationService');
const { reconcilePaymentAutomations } = require('./paymentAutomationService');
const { reconcileOperationalAutomationEvents } = require('./operationalAutomationDispatchService');

const reconcileCapacityAutomations = async () => {
  const events = await db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'automation-capacity-reconciliation' }, reason: 'list-capacity-automation-events' },
    async (client) => {
      const result = await client.query(`
        SELECT DISTINCT ar.organization_id, ar.event_id
          FROM automation_rules ar
          JOIN events_base e ON e.id = ar.event_id AND e.organization_id = ar.organization_id
         WHERE ar.enabled = TRUE AND ar.deleted_at IS NULL
           AND ar.trigger_type IN ('CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD')
           AND e.deleted_at IS NULL AND e.status = 'active'
           AND COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) > 0`);
      return result.rows;
    }
  );
  const executions = [];
  for (const event of events) {
    executions.push(...(await observeCapacityThresholds(event)));
  }
  return executions;
};

const scheduleCommunicationAutomations = async () => {
  await runWithGlobalContext(
  { actor: { type: 'worker', name: 'automation-communication-scheduler' }, reason: 'schedule-communication-automations' },
  () => db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'automation-communication-scheduler' }, reason: 'schedule-communication-automations' },
    async (client) => {
      const lock = await client.query("SELECT pg_try_advisory_xact_lock(hashtextextended('identifikte:automation-scheduler', 0)) AS acquired");
      if (lock.rows?.[0] && !lock.rows[0].acquired) return false;
      // Recalculate future event-based executions from the current event dates.
      // A changed date therefore moves the existing durable execution instead
      // of creating a second reminder.
      await client.query(`
        UPDATE automation_executions ex
           SET scheduled_for = CASE
             WHEN ex.trigger_type = 'EVENT_STARTS_IN'
               THEN e.start_date - make_interval(hours => split_part(ex.trigger_reference, ':', 6)::int)
             WHEN ex.trigger_type = 'EVENT_FINISHED'
               THEN e.end_date + make_interval(hours => split_part(ex.trigger_reference, ':', 4)::int)
             ELSE ex.scheduled_for
           END,
               updated_at = NOW()
          FROM events_base e
         WHERE ex.event_id = e.id
           AND ex.organization_id = e.organization_id
           AND ex.status IN ('PENDING', 'RETRYING')
           AND ex.trigger_type IN ('EVENT_STARTS_IN', 'EVENT_FINISHED')
      `);

      const queries = [
        `
          INSERT INTO automation_executions
            (organization_id, event_id, automation_rule_id, trigger_type, trigger_reference, idempotency_key, action_type, action_config_snapshot, conditions_snapshot, condition_tree_snapshot, condition_schema_version, execution_plan_snapshot, event_start_snapshot, rule_snapshot, trigger_snapshot, status, scheduled_for)
          SELECT ar.organization_id, e.id, ar.id, ar.trigger_type,
                 'event:' || e.id || ':registration:' || r.id || ':starts:' || (ar.trigger_config->>'hours_before'),
                 'event-starts:' || ar.id || ':' || r.id || ':' || (ar.trigger_config->>'hours_before'),
                 ar.action_type, ar.action_config, ar.conditions, ar.condition_tree, COALESCE(ar.condition_schema_version, 1), ar.execution_plan, e.start_date,
                 jsonb_build_object('id', ar.id, 'name', ar.name, 'scope', ar.scope, 'triggerType', ar.trigger_type, 'triggerConfig', ar.trigger_config, 'actionType', ar.action_type, 'actionConfig', ar.action_config, 'conditions', ar.conditions, 'conditionTree', ar.condition_tree, 'executionPlan', ar.execution_plan),
                 jsonb_build_object('type', ar.trigger_type, 'config', ar.trigger_config), 'PENDING',
                 GREATEST(e.start_date - make_interval(hours => (ar.trigger_config->>'hours_before')::int), NOW())
            FROM automation_rules ar
            JOIN events_base e ON e.organization_id = ar.organization_id
            JOIN registrations_base r ON r.event_id = e.id AND r.organization_id = e.organization_id
           WHERE ar.trigger_type = 'EVENT_STARTS_IN' AND ar.enabled = TRUE AND ar.deleted_at IS NULL
             AND (ar.scope = 'ORGANIZATION' OR ar.event_id = e.id)
             AND e.deleted_at IS NULL AND e.status = 'active'
             AND e.start_date > NOW()
             AND ar.created_at <= e.start_date - make_interval(hours => (ar.trigger_config->>'hours_before')::int)
             AND r.deleted_at IS NULL AND r.payment_status = 'paid' AND r.qr_code IS NOT NULL
          ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING
        `,
        `
          INSERT INTO automation_executions
            (organization_id, event_id, automation_rule_id, trigger_type, trigger_reference, idempotency_key, action_type, action_config_snapshot, conditions_snapshot, condition_tree_snapshot, condition_schema_version, execution_plan_snapshot, event_start_snapshot, rule_snapshot, trigger_snapshot, status, scheduled_for)
          SELECT ar.organization_id, e.id, ar.id, ar.trigger_type,
                 'registration:' || r.id,
                 'payment-pending:' || ar.id || ':' || r.id,
                 ar.action_type, ar.action_config, ar.conditions, ar.condition_tree, COALESCE(ar.condition_schema_version, 1), ar.execution_plan, e.start_date,
                 jsonb_build_object('id', ar.id, 'name', ar.name, 'scope', ar.scope, 'triggerType', ar.trigger_type, 'triggerConfig', ar.trigger_config, 'actionType', ar.action_type, 'actionConfig', ar.action_config, 'conditions', ar.conditions, 'conditionTree', ar.condition_tree, 'executionPlan', ar.execution_plan),
                 jsonb_build_object('type', ar.trigger_type, 'config', ar.trigger_config), 'PENDING',
                 GREATEST(r.created_at + make_interval(mins => (ar.trigger_config->>'minutes')::int), NOW())
            FROM automation_rules ar
            JOIN events_base e ON e.organization_id = ar.organization_id
            JOIN registrations_base r ON r.event_id = e.id AND r.organization_id = e.organization_id
           WHERE ar.trigger_type = 'PAYMENT_PENDING_TOO_LONG' AND ar.enabled = TRUE AND ar.deleted_at IS NULL
             AND (ar.scope = 'ORGANIZATION' OR ar.event_id = e.id)
             AND e.deleted_at IS NULL AND e.status = 'active'
             AND ar.created_at <= r.created_at
             AND r.deleted_at IS NULL AND r.payment_status = 'pending'
             AND COALESCE(r.buyer_total, r.ticket_price, 0) > 0
             AND COALESCE(r.registration_source, r.payment_provider, 'provider') NOT IN ('manual', 'complimentary')
          ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING
        `,
        `
          INSERT INTO automation_executions
            (organization_id, event_id, automation_rule_id, trigger_type, trigger_reference, idempotency_key, action_type, action_config_snapshot, conditions_snapshot, condition_tree_snapshot, condition_schema_version, execution_plan_snapshot, event_start_snapshot, rule_snapshot, trigger_snapshot, status, scheduled_for)
          SELECT ar.organization_id, e.id, ar.id, ar.trigger_type,
                 'event:' || e.id || ':finished:' || (ar.trigger_config->>'delay_hours'),
                 'event-finished:' || ar.id || ':' || (ar.trigger_config->>'delay_hours'),
                 ar.action_type, ar.action_config, ar.conditions, ar.condition_tree, COALESCE(ar.condition_schema_version, 1), ar.execution_plan, e.start_date,
                 jsonb_build_object('id', ar.id, 'name', ar.name, 'scope', ar.scope, 'triggerType', ar.trigger_type, 'triggerConfig', ar.trigger_config, 'actionType', ar.action_type, 'actionConfig', ar.action_config, 'conditions', ar.conditions, 'conditionTree', ar.condition_tree, 'executionPlan', ar.execution_plan),
                 jsonb_build_object('type', ar.trigger_type, 'config', ar.trigger_config), 'PENDING',
                 e.end_date + make_interval(hours => (ar.trigger_config->>'delay_hours')::int)
            FROM automation_rules ar
            JOIN events_base e ON e.organization_id = ar.organization_id
           WHERE ar.trigger_type = 'EVENT_FINISHED' AND ar.enabled = TRUE AND ar.deleted_at IS NULL
             AND (ar.scope = 'ORGANIZATION' OR ar.event_id = e.id)
             AND e.deleted_at IS NULL AND e.status NOT IN ('cancelled', 'archived')
             AND e.end_date IS NOT NULL
             AND ar.created_at <= e.end_date + make_interval(hours => (ar.trigger_config->>'delay_hours')::int)
          ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING
        `,
      ];
      for (const query of queries) await client.query(query);
      return true;
    }
  )
  );
  await reconcileCapacityAutomations();
  await reconcileGpsLost();
  const payments = await reconcilePaymentAutomations();
  await reconcileStaffPresence();
  await reconcileSystemOperationalAlerts();
  await reconcileVehicleOffline();
  await reconcileVehicleOfflineAlerts();
  await reconcileVehicleRouteDeviations();
  await reconcileOperationalAutomationEvents();
  return payments;
};

module.exports = { scheduleCommunicationAutomations, reconcileCapacityAutomations };
