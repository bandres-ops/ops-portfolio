import { describe, expect, it } from 'vitest';
import { getCreatedEventNavigation, getEventCreationOnboardingStep } from './eventCreationNavigation';

describe('getCreatedEventNavigation', () => {
  it.each(['quick', 'basic', 'custom'])('sends a %s event to its dashboard with creation details', (registrationMode) => {
    expect(getCreatedEventNavigation({ id: 'event-52', slug: 'peregrinacion', status: 'draft', registration_mode: registrationMode }))
      .toEqual({
        pathname: '/event/event-52',
        state: {
          eventCreated: true,
          createdEvent: { slug: 'peregrinacion', registrationMode, status: 'draft' },
        },
      });
  });

  it('does not create a destination if the API response has no event id', () => {
    expect(getCreatedEventNavigation(null, 'basic')).toBeNull();
  });
});

describe('getEventCreationOnboardingStep', () => {
  it.each(['quick', 'basic'])('skips form setup for %s registration', (registrationMode) => {
    expect(getEventCreationOnboardingStep(registrationMode)).toBe(6);
  });

  it('offers form setup for custom registration', () => {
    expect(getEventCreationOnboardingStep('custom')).toBe(5);
  });
});
