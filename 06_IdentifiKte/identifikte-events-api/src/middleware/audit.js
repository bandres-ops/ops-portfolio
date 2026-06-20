const { getRequestIp, getRequestUserAgent, recordAuditLog } = require('../services/auditLogger');

const auditAction = (options = {}) => {
  const {
    action,
    entity,
    getEntityId,
    getEventId,
    getActor,
    getDetails,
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
        const eventId = typeof getEventId === 'function' ? getEventId(req, res) : getEventId || req.eventAccess?.eventId || null;
        const details =
          typeof getDetails === 'function'
            ? getDetails(req, res)
            : (getDetails || req.auditDetails || {});

        await recordAuditLog({
          userId,
          role,
          action,
          entity,
          entityId,
          eventId,
          ip: getRequestIp(req),
          userAgent: getRequestUserAgent(req),
          details: {
            ...details,
            duration_ms: Date.now() - started,
            status_code: res.statusCode,
          },
        });
      } catch {
        // La auditoria nunca debe romper la respuesta principal.
      }
    });

    next();
  };
};

module.exports = {
  auditAction,
};
