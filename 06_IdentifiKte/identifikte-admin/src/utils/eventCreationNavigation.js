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

export function getEventCreationOnboardingStep(registrationMode) {
  return registrationMode === 'quick' || registrationMode === 'basic' ? 6 : 5;
}
