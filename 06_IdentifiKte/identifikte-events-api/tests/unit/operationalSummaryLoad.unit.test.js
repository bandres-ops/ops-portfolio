import { describe, expect, it } from 'vitest';
import summaryService from '../../src/services/operationalSummaryService.js';

describe('operational summary load states', () => {
  it('identifies upcoming events before snapshot resolution', () => {
    const event = {
      id: 'event-1',
      name: 'Evento próximo',
      status: 'draft',
      start_date: '2099-01-01T10:00:00.000Z',
      end_date: '2099-01-01T18:00:00.000Z',
      created_at: '2098-12-01T10:00:00.000Z',
      event_timezone: 'America/Argentina/Buenos_Aires',
    };
    expect(summaryService.isUpcomingEvent(event, new Date('2026-08-27T00:00:00.000Z'))).toBe(true);
    expect(summaryService.isUpcomingEvent(event, new Date('2099-01-02T00:00:00.000Z'))).toBe(false);
  });
});
