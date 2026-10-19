export function getCreatedEventNavigation(event, fallbackRegistrationMode) {
  if (!event?.id) return null;
  return {
    pathname: `/event/${event.id}`,
    state: {
      eventCreated: true,
      createdEvent: {
        slug: event.slug,
        registrationMode: event.registration_mode || fallbackRegistrationMode,
        status: event.status,
      },
    },
  };
}
