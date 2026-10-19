import { describe, expect, it } from 'vitest';
import { getCreatedEventNavigation } from './eventCreationNavigation';

describe('getCreatedEventNavigation', () => {
  it.each(['basic', 'custom'])('sends a %s event to its dashboard with creation details', (registrationMode) => {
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
