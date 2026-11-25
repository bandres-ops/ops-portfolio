const {
  registrationSortColumns,
} = require('../../../services/controllerSupport/admin/registrationSortColumns.js');
const { AppError } = require('../../../middleware/errorHandler');
const registrationRepository = require('../../../repositories/RegistrationRepository');
const { toAdminRegistrationDTO } = require('../../../dtos/registrationDto');
const getRegistrations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page = 1, limit = 50, status, search, sort = 'created_at' } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (safePage - 1) * safeLimit;
    const sortColumn = registrationSortColumns[sort];

    if (!sortColumn) {
      throw new AppError('Parametro sort invalido', 400, 'VALIDATION_ERROR');
    }

    const filters = { status, search, sortColumn };
    const pagination = { safeLimit, offset };

    const { total, registrations } = await registrationRepository.findRegistrationsWithFilters(
      eventId,
      filters,
      pagination
    );

    const stats = !req.query.skipStats
      ? await registrationRepository.getEventRegistrationStats(eventId)
      : null;

    res.json({
      success: true,
      data: {
        registrations: registrations.map(toAdminRegistrationDTO),
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.ceil(total / safeLimit),
        },
        ...(!req.query.skipStats && { stats }),
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { getRegistrations };
