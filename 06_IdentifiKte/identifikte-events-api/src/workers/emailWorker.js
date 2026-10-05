require('dotenv').config();
const db = require('../config/database');
const { logger } = require('../config/logger');
const { tenantStore, runWithGlobalContext } = require('../middleware/tenantContext');
const {
  EMAIL_JOB_TYPES,
  DEFAULT_VISIBILITY_TIMEOUT_MS,
  claimEmailJobs,
  markEmailJobFailed,
  markEmailJobSent,
} = require('../services/emailJobQueue');
const { sendPasswordResetEmail } = require('../services/passwordResetEmail');
const { recordWorkerPollSuccess } = require('../observability/workerHealth');
const { sendRegistrationQrEmail } = require('../services/registrationEmail');
const { sendAdminWelcomeEmail } = require('../services/adminWelcomeEmail');
const { sendPendingPaymentEmail } = require('../services/pendingPaymentEmail');
const { sendPasswordChangedEmail } = require('../services/passwordChangedEmail');
const { sendEventReminderEmail } = require('../services/eventReminderEmail');
const { sendAutomationCommunicationEmail } = require('../services/automationCommunicationEmail');
const { scheduleReminders } = require('../services/eventReminderScheduler');
const { sendTicketTransferEmail } = require('../services/ticketTransferEmail');
const { redactEmail } = require('../utils/redact');
const { resolveEmailBrandViewModel } = require('../services/emailBranding');
const { sendRecipient } = require('../services/postEventReportDeliveryService');
const { sendEmailVerificationEmail } = require('../services/emailVerificationEmail');
const { sendEmailChangeNotification } = require('../services/emailChangeEmail');
const { sendMagicLinkEmail } = require('../services/magicLinkEmail');
const { decrypt } = require('../services/cryptoService');

const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_WORKER_ID = `email-worker-${process.pid}`;

let activeWorker = null;

const parseNumber = (value, fallback) => {
  const parsed = Number.parseInt(String(value || ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const dispatchEmailJob = async (job) => {
  const payload = { ...(job.payload || {}) };
  try {
    payload.emailBrand = await resolveEmailBrandViewModel({ payload, organizationId: job.organization_id });
  } catch (error) {
    logger.warn({ jobId: job.id, err: { message: error.message, code: error.code } }, 'Email branding resolution failed; using platform fallback');
  }

  if (job.job_type === EMAIL_JOB_TYPES.REGISTRATION_QR) {
    if (payload.encryptedMagicToken) {
      payload.magicToken = decrypt(payload.encryptedMagicToken);
      delete payload.encryptedMagicToken;
    }
    return sendRegistrationQrEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.MAGIC_LINK) {
    return sendMagicLinkEmail(payload.attendee, decrypt(payload.encryptedToken), {
      queueJob: false,
      correlationId: payload._correlationId,
    });
  }

  if (job.job_type === EMAIL_JOB_TYPES.PASSWORD_RESET) {
    return sendPasswordResetEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.ADMIN_WELCOME) {
    return sendAdminWelcomeEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.PENDING_PAYMENT) {
    return sendPendingPaymentEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.PASSWORD_CHANGED) {
    return sendPasswordChangedEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.EVENT_REMINDER) {
    return sendEventReminderEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.AUTOMATION_COMMUNICATION) {
    return sendAutomationCommunicationEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.TICKET_TRANSFER) {
    return sendTicketTransferEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.POST_EVENT_REPORT) {
    return sendRecipient({ organizationId: job.organization_id, deliveryId: payload.deliveryId, recipientId: payload.recipientId, job });
  }

  if (job.job_type === EMAIL_JOB_TYPES.EMAIL_VERIFICATION) {
    if (payload.encryptedVerifyUrl) {
      payload.verifyUrl = decrypt(payload.encryptedVerifyUrl);
      delete payload.encryptedVerifyUrl;
    }
    return sendEmailVerificationEmail(payload);
  }

  if (job.job_type === EMAIL_JOB_TYPES.EMAIL_CHANGE_NOTIFICATION) {
    return sendEmailChangeNotification(payload);
  }

  throw new Error(`Unsupported email job type: ${job.job_type}`);
};

const processEmailJob = async (job) => {
  const correlationId = job.payload?._correlationId;
  const jobLogger = correlationId ? logger.child({ correlation_id: correlationId }) : logger;

  try {
    // Inject the tenant context so child functions (like sendMail) can resolve the org credentials
    await tenantStore.run({ organizationId: job.organization_id, idempotencyKey: job.id }, async () => {
      await dispatchEmailJob(job);
    });
    
    await markEmailJobSent(db, job.id);

    jobLogger.info(
      {
        jobId: job.id,
        jobType: job.job_type,
        attempts: job.attempts,
        recipientEmail: redactEmail(job.recipient_email),
      },
      'Email job sent'
    );

    return { status: 'sent' };
  } catch (error) {
    const updatedJob = await markEmailJobFailed(db, job, error);

    jobLogger.error(
      {
        jobId: job.id,
        jobType: job.job_type,
        attempts: job.attempts,
        recipientEmail: redactEmail(job.recipient_email),
        nextRunAt: updatedJob.available_at,
        terminalFailure: job.attempts >= job.max_attempts,
        err: { message: error.message || String(error), code: error.code },
      },
      'Email job failed'
    );

    return {
      status: 'failed',
      terminalFailure: job.attempts >= job.max_attempts,
      nextRunAt: updatedJob.available_at,
    };
  }
};

const pollOnce = async ({ workerId, batchSize, visibilityTimeoutMs }) => {
  const jobs = await claimEmailJobs({
    client: db,
    limit: batchSize,
    workerId,
    visibilityTimeoutMs,
  });

  // Procesamiento concurrente limitado por el batchSize (evita saturar al proveedor SMTP/API)
  await Promise.allSettled(jobs.map(job => processEmailJob(job)));

  return jobs.length;
};

const startEmailWorker = async ({
  pollIntervalMs = parseNumber(process.env.EMAIL_WORKER_POLL_INTERVAL_MS, DEFAULT_POLL_INTERVAL_MS),
  batchSize = parseNumber(process.env.EMAIL_WORKER_BATCH_SIZE, DEFAULT_BATCH_SIZE),
  visibilityTimeoutMs = parseNumber(
    process.env.EMAIL_WORKER_VISIBILITY_TIMEOUT_MS,
    DEFAULT_VISIBILITY_TIMEOUT_MS
  ),
  workerId = process.env.EMAIL_WORKER_ID || DEFAULT_WORKER_ID,
  registerSignalHandlers = true,
  pollOnceFn = pollOnce,
  scheduleRemindersFn = scheduleReminders,
} = {}) => {
  if (activeWorker) return activeWorker.handle;

  let stopping = false;
  let lastScheduleRun = 0;
  const SCHEDULER_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
  let wakeTimer = null;
  let wakeResolver = null;
  let loopPromise = Promise.resolve();

  const waitForNextPoll = () => new Promise((resolve) => {
    wakeResolver = resolve;
    wakeTimer = setTimeout(() => {
      wakeTimer = null;
      wakeResolver = null;
      resolve();
    }, pollIntervalMs);
  });

  const stop = async () => {
    stopping = true;
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
    if (wakeResolver) {
      const resolve = wakeResolver;
      wakeResolver = null;
      resolve();
    }
    await loopPromise;
  };

  const loop = async () => {
    while (!stopping) {
      try {
        const now = Date.now();
        if (now - lastScheduleRun >= SCHEDULER_INTERVAL_MS) {
          lastScheduleRun = now;
          await runWithGlobalContext(
            { actor: { type: 'worker', name: 'email-worker' }, reason: 'schedule-reminders' },
            () => scheduleRemindersFn()
          ).catch(err => logger.error({ err }, 'Scheduler error'));
        }

        const processedCount = await runWithGlobalContext(
          { actor: { type: 'worker', name: 'email-worker' }, reason: 'process-email-queue' },
          () => pollOnceFn({ workerId, batchSize, visibilityTimeoutMs })
        );
        recordWorkerPollSuccess('email');

        if (processedCount === 0) {
          await waitForNextPoll();
        }
      } catch (error) {
        logger.error({ err: error, workerId }, 'Email worker poll failed');
        await waitForNextPoll();
      }
    }
  };

  const shutdown = async (signal) => {
    logger.warn({ signal, workerId }, 'Email worker stopping');
    await stop();
  };

  const signalHandlers = registerSignalHandlers ? {
    SIGINT: () => { void shutdown('SIGINT'); },
    SIGTERM: () => { void shutdown('SIGTERM'); },
  } : null;

  if (signalHandlers) {
    process.once('SIGINT', signalHandlers.SIGINT);
    process.once('SIGTERM', signalHandlers.SIGTERM);
  }

  logger.info({ workerId, pollIntervalMs, batchSize }, 'Email worker started');
  const handle = {
    workerId,
    stop,
    done: null,
  };
  activeWorker = { handle };
  loopPromise = loop().finally(() => {
    if (signalHandlers) {
      process.removeListener('SIGINT', signalHandlers.SIGINT);
      process.removeListener('SIGTERM', signalHandlers.SIGTERM);
    }
    if (activeWorker?.handle === handle) activeWorker = null;
  });
  handle.done = loopPromise;

  return handle;
};

if (require.main === module) {
  startEmailWorker()
    .then((worker) => worker.done)
    .catch((error) => {
      logger.error({ err: error }, 'Email worker crashed');
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.pool.end();
    });
}

module.exports = {
  startEmailWorker,
  pollOnce,
  processEmailJob,
};
