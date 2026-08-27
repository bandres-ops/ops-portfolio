import { afterEach, describe, expect, it } from 'vitest';

const service = require('../../src/services/publicApiService');

describe('public API v1 contracts', () => {
  const previousSecret = process.env.API_KEY_HASH_SECRET;

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.API_KEY_HASH_SECRET;
    else process.env.API_KEY_HASH_SECRET = previousSecret;
  });

  it('uses bounded limits and signed opaque cursors', () => {
    expect(service.parseLimit(undefined)).toBe(50);
    expect(service.parseLimit('100')).toBe(100);
    expect(() => service.parseLimit('1000')).toThrowError(/entre 1 y 100/);
    process.env.API_KEY_HASH_SECRET = 'cursor-test-secret';
    const cursor = service.encodeCursor({ resource: 'events', createdAt: new Date().toISOString(), id: '123e4567-e89b-12d3-a456-426614174000' });
    expect(service.decodeCursor(cursor, 'events')).toMatchObject({ resource: 'events' });
    expect(() => service.decodeCursor(`${cursor}x`, 'events')).toThrowError(/cursor/);
  });

  it('serializes only approved public fields', () => {
    const event = service.eventDto({ id: 'event-1', name: 'Demo', status: 'active', start_date: new Date(), end_date: new Date(), created_at: new Date(), updated_at: new Date(), registration_count: 3, organization_id: 'secret-org', settings: { private: true } });
    expect(event).toMatchObject({ id: 'event-1', name: 'Demo', registrationCount: 3 });
    expect(event).not.toHaveProperty('organization_id');
    expect(event).not.toHaveProperty('settings');
    const registration = service.registrationDto({ id: 'r-1', event_id: 'e-1', payment_status: 'paid', ticket_type: 'General', created_at: new Date(), qr_code: 'secret', email: 'private@example.com', full_name: 'Private' });
    expect(registration).not.toHaveProperty('email');
    expect(registration).not.toHaveProperty('qr_code');
    expect(registration).not.toHaveProperty('full_name');
  });

  it('binds cursors to the authenticated organization, resource, and filters', () => {
    process.env.API_KEY_HASH_SECRET = 'cursor-test-secret';
    const filters = { event_id: '123e4567-e89b-12d3-a456-426614174000' };
    const cursor = service.encodeCursor({ resource: 'registrations', organizationId: 'org-a', filterHash: require('crypto').createHash('sha256').update(JSON.stringify(filters, Object.keys(filters).sort())).digest('hex'), createdAt: new Date().toISOString(), id: '123e4567-e89b-12d3-a456-426614174001' });
    expect(service.decodeCursor(cursor, 'registrations', 'org-a', filters)).toMatchObject({ organizationId: 'org-a' });
    expect(() => service.decodeCursor(cursor, 'registrations', 'org-b', filters)).toThrowError(/cursor/);
    expect(() => service.decodeCursor(cursor, 'registrations', 'org-a', { event_id: '123e4567-e89b-12d3-a456-426614174002' })).toThrowError(/cursor/);
  });

  it('rejects unknown collection parameters instead of allowing an unreviewed query surface', () => {
    expect(() => service.assertAllowedQuery({ limit: '10', sort: 'created_at' }, ['limit'])).toThrowError(/no soportado/);
  });
});
