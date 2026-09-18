import { describe, expect, it } from 'vitest';
const { randomUUID } = require('crypto');
const { queueRegistrationQrEmail } = require('../../src/services/registrationEmail');

describe('manual QR resend delivery identity', () => {
  const payload = { registration: { id: 'registration-1', email: 'recipient@example.com' }, event: { id: 'event-1' } };
  function queueClient() {
    const jobs = new Map();
    return { jobs, query: async (_sql, args) => {
      const key = args[7];
      expect(args[8]).toBe(false);
      if (!jobs.has(key)) jobs.set(key, { id: randomUUID(), idempotency_key: key, payload: JSON.parse(args[2]) });
      return { rows: [jobs.get(key)] };
    } };
  }
  it('creates new provider job identities for manual resends while preserving the original', async () => {
    const client = queueClient();
    const original = await queueRegistrationQrEmail(payload, {client});
    const resend = await queueRegistrationQrEmail(payload, {client, resetExisting: true});
    const secondResend = await queueRegistrationQrEmail(payload, {client, resetExisting: true});
    expect(new Set([original.id, resend.id, secondResend.id]).size).toBe(3);
    expect((await queueRegistrationQrEmail(payload, {client})).id).toBe(original.id);
  });
  it('deduplicates the same explicit request but allows a later request', async () => {
    const client = queueClient();
    const options = {client, resetExisting: true, correlationId: 'request-1'};
    const first = await queueRegistrationQrEmail(payload, options);
    expect((await queueRegistrationQrEmail(payload, options)).id).toBe(first.id);
    expect((await queueRegistrationQrEmail(payload, {...options, correlationId: 'request-2'})).id).not.toBe(first.id);
  });
});
