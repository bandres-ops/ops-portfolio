const {
  validateCreatedEventFreeAccess,
} = require('../../../services/superadmin/events/validateCreatedEventFreeAccess.js');
const { insertSuperadminEvent } = require('../../../repositories/superadmin/events/insertSuperadminEvent.js');
const { sanitizeIntegrationSettings } = require('../../../services/eventSettingsService');
const { AppError } = require('../../../middleware/errorHandler');
const { hasFeature } = require('../../../services/billing/featureEntitlementService');

const db = require('../../../config/database');
const { generateSlug } = require('../../../services/controllerSupport/superadmin/generateSlug.js');
const { toAdminEventDto } = require('../../../dtos/eventSettingsDto');
const { FRONTEND_URL } = require('../../../config/appConfig');
const createEvent = async (req, res, next) => {
  try {
    let { name, description, dates, location, settings, adminId, status, registration_mode } = req.body;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    settings = sanitizeIntegrationSettings(settings || {});
    const ticketQuantity = (settings.ticket_types || []).reduce((sum, ticket) => sum + ticket.quantity, 0);
    if (settings.ticket_types && ticketQuantity > Number(settings.capacity || 0)) {
      throw new AppError(
        'La suma de cupos por entrada supera la capacidad total del evento',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (settings.payment_methods !== undefined && !canManagePayments) {
      throw new AppError('No tenes permisos para configurar cobros', 403, 'FORBIDDEN');
    }

    if (['admin', 'owner'].includes(req.user.role)) {
      adminId = req.user.id;
      status = 'draft'; // Require superadmin approval
    } else {
      status = status || 'active';
    }

    // Comprobar si el plan permite eventos gratuitos
    const allowsFreeEvents = await hasFeature(req.user.organizationId, null, 'FREE_EVENTS');

    validateCreatedEventFreeAccess({ settings, allowsFreeEvents, status });

    // Verificar que el admin existe
    const adminCheck = await db.query(`SELECT id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`, [
      adminId,
    ]);
    if (adminCheck.rows.length === 0) {
      throw new AppError('Admin no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const slug = generateSlug(name);

    const { result } = await insertSuperadminEvent({
      req,
      adminId,
      name,
      description,
      slug,
      dates,
      location,
      settings,
      status,
      registration_mode,
    });

    req.auditEntityId = result.rows[0].id;
    req.auditEventId = result.rows[0].id;
    req.auditOrganizationId = result.rows[0].organization_id;
    req.auditDetails = {
      admin_id: adminId,
      name,
    };

    res.status(201).json({
      success: true,
      data: {
        event: toAdminEventDto(result.rows[0], { canManagePayments }),
        adminAccess: {
          baseUrl: `${FRONTEND_URL}/event/${result.rows[0].id}`,
          credentialsEmail: 'Credenciales enviadas al admin',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { createEvent };
