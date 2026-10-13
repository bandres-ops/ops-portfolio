const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  issuePhysicalCredential,
  reissuePhysicalCredential,
  revokeCredential,
  listProfileCredentials,
} = require('../services/participantCredentialService');

const requireOrganizationContext = (req) => {
  const organizationId = req.user?.organizationId;
  if (!organizationId) throw new AppError('Contexto de organización requerido.', 403, 'ORGANIZATION_CONTEXT_REQUIRED');
  return organizationId;
};

const requireActor = (req) => {
  if (!req.user?.id || !req.user?.role) throw new AppError('Autenticación requerida.', 401, 'UNAUTHORIZED');
  return { id: req.user.id, role: req.user.role };
};

const listCredentials = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const credentials = await db.withTenantTransaction(organizationId, (client) => listProfileCredentials({
      client,
      organizationId,
      profileId: req.params.profileId,
    }));
    res.json({ success: true, data: { credentials } });
  } catch (error) {
    next(error);
  }
};

const issueCredential = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const actor = requireActor(req);
    const issued = await db.withTenantTransaction(organizationId, (client) => issuePhysicalCredential({
      client, organizationId, profileId: req.params.profileId, actor, req,
    }));
    res.status(201).json({
      success: true,
      data: {
        credential: issued.credential,
        qrPayload: `identifikte:${issued.qrPayload}`,
      },
    });
  } catch (error) {
    next(error);
  }
};

const reissueCredential = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const actor = requireActor(req);
    const issued = await db.withTenantTransaction(organizationId, (client) => reissuePhysicalCredential({
      client,
      organizationId,
      profileId: req.params.profileId,
      actor,
      req,
      reason: req.body.reason || null,
    }));
    res.status(201).json({
      success: true,
      data: {
        credential: issued.credential,
        qrPayload: `identifikte:${issued.qrPayload}`,
        revokedCredentialId: issued.revokedCredentialId,
      },
    });
  } catch (error) {
    next(error);
  }
};

const revokeProfileCredential = async (req, res, next) => {
  try {
    const organizationId = requireOrganizationContext(req);
    const actor = requireActor(req);
    const credential = await db.withTenantTransaction(organizationId, (client) => revokeCredential({
      client,
      organizationId,
      credentialId: req.params.credentialId,
      actor,
      req,
      reason: req.body.reason || null,
    }));
    res.json({ success: true, data: { credential } });
  } catch (error) {
    next(error);
  }
};

module.exports = { listCredentials, issueCredential, reissueCredential, revokeProfileCredential };
