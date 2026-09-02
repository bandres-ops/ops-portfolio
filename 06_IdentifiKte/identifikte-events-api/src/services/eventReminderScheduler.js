const db = require('../config/database');
const { queueEventReminderEmail } = require('./eventReminderEmail');
const { logger } = require('../config/logger');
const { runWithGlobalContext } = require('../middleware/tenantContext');

const scheduleReminders = async () => {
  try {
    return await runWithGlobalContext({ actor: { type: 'worker', name: 'event-reminders' }, reason: 'enqueue-event-reminders' }, async () => db.withGlobalTransaction({ actor: { type: 'worker', name: 'event-reminders' }, reason: 'enqueue-event-reminders' }, async (client) => {
    const lock = await client.query("SELECT pg_try_advisory_xact_lock(hashtextextended('identifikte:event-reminder-scheduler', 0)) AS acquired");
    if (lock.rows?.[0] && !lock.rows[0].acquired) return { skipped: true, reason: 'SCHEDULER_LOCK_BUSY' };
    const processRemindersBulk = async (intervalStart, intervalEnd, reminderType) => {
      const result = await client.query(`
        INSERT INTO email_jobs (
          job_type,
          recipient_email,
          payload,
          organization_id,
          status,
          attempts,
          max_attempts,
          available_at
        )
        SELECT 
          'event_reminder',
          r.email,
          jsonb_build_object(
            'recipientEmail', r.email,
            'eventName', e.name,
            'startDate', e.start_date,
            'endDate', e.end_date,
            'location', e.location,
            'eventId', e.id,
            'reminderType', $3::text,
            'registrationId', r.id
          ),
          e.organization_id,
          'pending',
          0,
          5,
          NOW()
        FROM registrations r
        JOIN events e ON r.event_id = e.id
        WHERE r.payment_status = 'paid' 
          AND r.checked_in = false
          AND e.start_date BETWEEN NOW() + $1::interval AND NOW() + $2::interval
          AND NOT EXISTS (
            SELECT 1 FROM email_jobs ej
            WHERE ej.job_type = 'event_reminder' 
              AND ej.payload->>'registrationId' = r.id::text
              AND ej.payload->>'reminderType' = $3::text
          )
          AND NOT EXISTS (
            SELECT 1
              FROM automation_rules ar
             WHERE ar.organization_id = e.organization_id
               AND ar.event_id = e.id
               AND ar.trigger_type = 'EVENT_STARTS_IN'
               AND ar.enabled = TRUE
               AND ar.deleted_at IS NULL
               AND ar.trigger_config->>'hours_before' = CASE WHEN $3::text = '24h' THEN '24' ELSE '__automation_v1_slot__' END
          )
        RETURNING id;
      `, [intervalStart, intervalEnd, reminderType]);

      if (result.rowCount > 0) {
        logger.info({ enqueuedCount: result.rowCount, reminderType }, 'Enqueued event reminders in bulk');
      }
    };

    // 24 Hour query
    await processRemindersBulk('23.5 hours', '24.5 hours', '24h');
    
    // 2 Hour query
    await processRemindersBulk('1.5 hours', '2.5 hours', '2h');
    }));

  } catch (error) {
    logger.error({ err: error }, 'Error running event reminder scheduler');
  }
};

module.exports = { scheduleReminders };
