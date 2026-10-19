import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createEventValidation } = require('../../src/validation/requestSchemas');

describe('create event request validation', () => {
  const frontendPayload = {
    name: 'Evento de prueba',
    description: null,
    dates: {
      startDate: '2027-10-21T03:00:00.000Z',
      endDate: '2027-10-21T05:00:00.000Z',
    },
    location: { address: 'TX' },
    settings: { capacity: 10, price: 1 },
    registration_mode: 'basic',
    status: 'draft',
    adminId: '9dbaeb3f-b275-4ae5-a252-97c720519517',
  };

  it('accepts the event creation payload sent by the admin wizard', () => {
    expect(() => createEventValidation.body.parse(frontendPayload)).not.toThrow();
  });

  it('continues to reject unsupported event status values', () => {
    expect(createEventValidation.body.safeParse({ ...frontendPayload, status: 'published' }).success).toBe(false);
  });
});
