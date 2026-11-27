const { validateAddonCapacity } = require('./validateAddonCapacity');
const { makePublicRegistrationAccountNeutral } = require('../registrationFormSchema');
const { normalizeRegistrationFormSchema } = require('../registrationFormSchema');
const { projectSchemaByMode } = require('../registrationFormSchema');
const { validateRegistrationSubmission } = require('../registrationFormSchema');
const { resolveConfiguredTicket } = require('../ticketPricing');
const { getConsumedOptions } = require('../registrationCore');

const validateCheckoutRequest = async ({ event, submission, client }) => {
  const capacity = Number(event.capacity || 0);
  const occupiedSpots = Number(event.occupied_spots || 0);

  const normalizedSchema = makePublicRegistrationAccountNeutral(
    normalizeRegistrationFormSchema(
      projectSchemaByMode(event.registration_form_schema, event.registration_mode)
    )
  );

  // Public registration never authenticates an existing attendee and never
  // persists the submitted password. Access is established later through a
  // magic link, so password requirements must not vary by account existence.

  const { coreValues, additionalData } = validateRegistrationSubmission(normalizedSchema, submission);
  const configuredTicketTypes = Array.isArray(event.settings?.ticket_types)
    ? event.settings.ticket_types
    : [];
  const selectedTicket = resolveConfiguredTicket(configuredTicketTypes, coreValues.ticket_type);

  // Validate consumed options (Inventory/Limits Check)
  const consumedOptions = await getConsumedOptions(client, event.id);
  validateAddonCapacity({ normalizedSchema, additionalData, consumedOptions });
  return { capacity, occupiedSpots, normalizedSchema, coreValues, additionalData, selectedTicket };
};
module.exports = { validateCheckoutRequest };
