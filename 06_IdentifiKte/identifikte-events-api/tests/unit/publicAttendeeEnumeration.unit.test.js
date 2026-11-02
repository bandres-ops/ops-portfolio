import { describe, expect, it, vi } from 'vitest';

const { checkEmailExists, PUBLIC_EMAIL_RESPONSE } = require('../../src/controllers/publicAttendeeController');

const invoke = (email) => {
  const observed = { status: 200, headers: {}, body: null };
  const response = {
    set(name, value) { observed.headers[name.toLowerCase()] = value; return this; },
    status(value) { observed.status = value; return this; },
    json(value) { observed.body = value; return this; },
  };
  const next = vi.fn();
  checkEmailExists({ query: { email } }, response, next);
  return { ...observed, next };
};

describe('public attendee email response', () => {
  it('is byte-for-byte equivalent for existing-looking, unknown and missing emails', () => {
    const existing = invoke('known@example.test');
    const unknown = invoke('unknown@example.test');
    const missing = invoke(undefined);
    const observable = ({ status, headers, body }) => ({ status, headers, serializedBody: JSON.stringify(body) });

    expect(observable(existing)).toEqual(observable(unknown));
    expect(observable(unknown)).toEqual(observable(missing));
    expect(observable(existing)).toEqual({
      status: 202,
      headers: { 'cache-control': 'no-store', pragma: 'no-cache' },
      serializedBody: JSON.stringify(PUBLIC_EMAIL_RESPONSE),
    });
    expect(existing.next).not.toHaveBeenCalled();
  });

  it('does not expose the former exists boolean anywhere in the response', () => {
    const body = invoke('known@example.test').body;
    expect(body).not.toHaveProperty('data');
    expect(JSON.stringify(body)).not.toMatch(/exists/i);
  });
});
