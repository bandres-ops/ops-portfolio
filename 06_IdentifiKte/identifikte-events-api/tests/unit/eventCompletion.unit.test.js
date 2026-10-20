import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isEventEnded, assertEventRegistrationsOpen } = require('../../src/services/eventCompletion');

describe('event registration completion rules', () => {
  const now = new Date('2026-10-19T12:00:00.000Z');

  it('treats the official finished status as closed even when seats remain', () => {
    expect(isEventEnded({ status: 'finished', end_date: '2026-10-20T12:00:00.000Z' }, now)).toBe(true);
    expect(() => assertEventRegistrationsOpen({ status: 'finished' }, now)).toThrow(expect.objectContaining({ statusCode: 410, code: 'EVENT_FINISHED' }));
  });

  it('treats a cancelled event as closed for all new registrations', () => {
    expect(isEventEnded({ status: 'cancelled' }, now)).toBe(true);
    expect(() => assertEventRegistrationsOpen({ status: 'cancelled' }, now)).toThrow(expect.objectContaining({ statusCode: 410, code: 'EVENT_FINISHED' }));
  });

  it('closes an active event once its end timestamp has passed', () => {
    expect(isEventEnded({ status: 'active', end_date: '2026-10-19T11:59:59.999Z' }, now)).toBe(true);
    expect(() => assertEventRegistrationsOpen({ status: 'active', end_date: '2026-10-19T11:59:59.999Z' }, now)).toThrow(expect.objectContaining({ code: 'EVENT_FINISHED' }));
  });

  it('leaves an active future event open and does not date-close drafts', () => {
    expect(isEventEnded({ status: 'active', end_date: '2026-10-20T12:00:00.000Z' }, now)).toBe(false);
    expect(isEventEnded({ status: 'draft', end_date: '2020-01-01T00:00:00.000Z' }, now)).toBe(false);
  });
});
