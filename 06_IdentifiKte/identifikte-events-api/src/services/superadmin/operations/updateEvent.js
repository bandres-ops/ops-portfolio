const { validateUpdatedEventFreeAccess } = require('../events/validateUpdatedEventFreeAccess.js');
const { validateEventSettingsUpdate } = require('../events/validateEventSettingsUpdate.js');
const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');

const { normalizeSlug } = require('../../controllerSupport/superadmin/normalizeSlug.js');
const { generateSlug } = require('../../controllerSupport/superadmin/generateSlug.js');

const { toAdminEventDto } = require('../../../dtos/eventSettingsDto');
const executeUpdateEvent = async (context, { reply, fail }) => {
  try {
    const { eventId } = context.params;
    const { name, description, dates, location, status, registration_mode } = context.body;
    let { settings } = context.body;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(context.user?.role);

    let query = `SELECT * FROM events WHERE id = $1`;
    let queryParams = [eventId];
    if (['admin', 'owner'].includes(context.user.role)) {
      query += ` AND organization_id = $2`;
      queryParams.push(context.user.organizationId);
    }

    const existing = await db.query(query, queryParams);
    if (existing.rows.length === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    const existingEvent = existing.rows[0];
    if (settings !== undefined) {
      ({ settings } = await validateEventSettingsUpdate({ settings, existingEvent, canManagePayments }));
    }

    // Keep the public URL aligned with the event name. Preserve the previous
    // slug as an alias so links already shared continue to resolve.
    const nextEventName = typeof name === 'string' ? name.trim() : existingEvent.name;
    const currentSlugBase = String(existingEvent.slug || '').replace(/-[0-9a-f]{6}$/i, '');
    const slugNeedsRefresh = normalizeSlug(nextEventName) !== currentSlugBase;
    const nextSlug = slugNeedsRefresh ? generateSlug(nextEventName) : existingEvent.slug;
    if (slugNeedsRefresh && existingEvent.slug) {
      const settingsForSlug = settings !== undefined ? settings : existingEvent.settings || {};
      const previousSlugs = Array.isArray(existingEvent.settings?.public_slug_aliases)
        ? existingEvent.settings.public_slug_aliases.filter(
            (slug) => typeof slug === 'string' && slug.length <= 200
          )
        : [];
      settings = {
        ...settingsForSlug,
        public_slug_aliases: [...new Set([...previousSlugs, existingEvent.slug])],
      };
    }

    // Check plan limits for free events
    await validateUpdatedEventFreeAccess({ existingEvent, status, settings });

    const result = await db.query(
      `UPDATE events SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        start_date = COALESCE($3, start_date),
        end_date = COALESCE($4, end_date),
        location = COALESCE($5::jsonb, location),
        settings = COALESCE($6::jsonb, settings),
        status = COALESCE($7, status),
        registration_mode = COALESCE($8, registration_mode),
        slug = $9,
        updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        name,
        description,
        dates?.startDate,
        dates?.endDate,
        location ? JSON.stringify(location) : null,
        settings ? JSON.stringify(settings) : null,
        status,
        registration_mode,
        nextSlug,
        existingEvent.id,
      ]
    );

    const { calculateDiff } = require('../../../utils/auditUtils');
    const diffConfig = [
      { field: 'name', label: 'Nombre' },
      { field: 'slug', label: 'Enlace público' },
      { field: 'description', label: 'Descripción' },
      { field: 'start_date', label: 'Fecha de inicio' },
      { field: 'end_date', label: 'Fecha de finalización' },
      { field: 'location', label: 'Ubicación', transform: (val) => val?.name || val },
      { field: 'status', label: 'Estado' },
      { field: 'settings', label: 'Configuración', ignoreIfEmpty: true },
    ];

    context.auditEntityId = result.rows[0].id;
    context.auditEventId = result.rows[0].id;
    context.auditOrganizationId = result.rows[0].organization_id;
    context.auditDetails = {
      changed_fields: calculateDiff(
        toAdminEventDto(existingEvent, { canManagePayments }),
        toAdminEventDto(result.rows[0], { canManagePayments }),
        diffConfig
      ),
    };

    reply({ success: true, data: { event: toAdminEventDto(result.rows[0], { canManagePayments }) } });
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeUpdateEvent };
