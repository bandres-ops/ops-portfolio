const { getRequestIp, getRequestUserAgent, recordAuditLog } = require('../services/auditLogger');
const { logger } = require('../config/logger');
const db = require('../config/database');

const auditAction = (options = {}) => {
  const {
    action,
    entity,
    getEntityId,
    getEventId,
    getActor,
    getDetails,
    getOrganizationId,
    successOnly = true,
  } = options;

  return (req, res, next) => {
    const started = Date.now();

    res.on('finish', async () => {
      try {
        if (successOnly && res.statusCode >= 400) {
          return;
        }

        const actor = typeof getActor === 'function' ? getActor(req, res) : (req.user || req.auditActor || null);
        const userId = actor?.id || null;
        const role = actor?.role || null;

        if (!userId || !role) {
          return;
        }

        const entityId =
          typeof getEntityId === 'function'
            ? getEntityId(req, res)
            : getEntityId || req.auditEntityId || null;
        const eventId = typeof getEventId === 'function'
          ? getEventId(req, res)
          : getEventId || req.auditEventId || req.eventAccess?.eventId || req.params?.eventId || null;
        const details =
          typeof getDetails === 'function'
            ? getDetails(req, res)
            : (getDetails || req.auditDetails || {});
        let organizationId = typeof getOrganizationId === 'function'
          ? getOrganizationId(req, res)
          : getOrganizationId || req.auditOrganizationId || req.eventAccess?.organizationId || null;

        // Global actors may operate on a tenant event. Resolve ownership from
        // the persisted resource rather than attributing the audit to the
        // platform actor's organization.
        if (!organizationId && eventId) {
          const eventResult = await db.query(
            'SELECT organization_id FROM events_base WHERE id = $1 LIMIT 1',
            [eventId]
          );
          organizationId = eventResult.rows[0]?.organization_id || null;
        }
        organizationId ||= req.auditActor?.organizationId || req.user?.organizationId || null;

        if (!organizationId) {
          const error = new Error('Audit organization context is required');
          error.code = 'AUDIT_ORGANIZATION_REQUIRED';
          throw error;
        }

        await recordAuditLog({
          userId,
          role,
          action,
          entity,
          entityId,
          eventId,
          organizationId,
          ip: getRequestIp(req),
          userAgent: getRequestUserAgent(req),
          details: {
            ...details,
            duration_ms: Date.now() - started,
            status_code: res.statusCode,
          },
        });
      } catch (error) {
        // This runs after the response is committed: report a safe summary,
        // never request data or audit details that could contain credentials.
        logger.error({
          action,
          entity,
          entityId: req.auditEntityId || req.params?.eventId || null,
          eventId: req.auditEventId || req.eventAccess?.eventId || null,
          organizationId: req.auditOrganizationId || req.user?.organizationId || null,
          actorId: (req.user || req.auditActor)?.id || null,
          errorCode: error?.code || 'AUDIT_WRITE_FAILED',
        }, 'Audit log persistence failed');
      }
    });

    next();
  };
};

module.exports = {
  auditAction,
};
