import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { getParticipant } = require('../../src/services/participantCardService');

describe('participant profile event summary', () => {
  it('returns only profile-linked registrations with their payment and attendance facts', async () => {
    const calls = [];
    const client = {
      query: vi.fn(async (sql, params = []) => {
        const query = String(sql);
        calls.push({ query, params });
        if (query.includes('FROM organization_participant_profiles')) return { rows: [{ id: 'profile-a', full_name: 'Ada' }] };
        if (query.includes('FROM participant_cards')) return { rows: [] };
        if (query.includes('FROM participant_credentials')) return { rows: [] };
        if (query.includes('FROM registrations r JOIN events')) return { rows: [{
          registration_id: 'registration-a', event_id: 'event-a', event_name: 'Evento de prueba',
          payment_status: 'paid', ticket_type: 'General', checked_in: true,
        }] };
        return { rows: [] };
      }),
    };

    const result = await getParticipant({ client, organizationId: 'org-a', profileId: 'profile-a' });

    expect(result.events).toEqual([expect.objectContaining({
      registration_id: 'registration-a', payment_status: 'paid', ticket_type: 'General', checked_in: true,
    })]);
    const registrationsQuery = calls.find(({ query }) => query.includes('FROM registrations r JOIN events'));
    expect(registrationsQuery.query).toContain('r.payment_status');
    expect(registrationsQuery.query).toContain('r.ticket_type');
    expect(registrationsQuery.query).toContain('r.participant_profile_id = $2');
    expect(registrationsQuery.params).toEqual(['org-a', 'profile-a']);
  });
});
