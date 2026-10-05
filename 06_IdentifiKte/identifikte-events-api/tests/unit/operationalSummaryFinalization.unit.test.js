import { describe, expect, it } from 'vitest';
import summaryService from '../../src/services/operationalSummaryService.js';

describe('operational summary finalization policy', () => {
  const finishedEvent = { status: 'finished', end_date: '2026-08-27T20:00:00.000Z' };

  it('does not finalize an active event before its scheduled end', () => {
    expect(summaryService.finalizationEligibility(
      { status: 'active', end_date: '2026-08-27T20:00:00.000Z' },
      new Date('2026-08-27T19:59:59.999Z'),
    ).status).toBe('NOT_READY');
  });

  it('allows an active event to finalize after its scheduled end and settlement', () => {
    expect(summaryService.finalizationEligibility(
      { status: 'active', end_date: '2026-08-27T20:00:00.000Z' },
      new Date('2026-08-27T20:11:00.000Z'),
    ).status).toBe('READY_TO_FINALIZE');
  });

  it('keeps a bounded settlement period after the event end', () => {
    expect(summaryService.finalizationEligibility(finishedEvent, new Date('2026-08-27T20:05:00.000Z')).reason).toBe('SETTLEMENT_PERIOD_ACTIVE');
    expect(summaryService.finalizationEligibility(finishedEvent, new Date('2026-08-27T20:11:00.000Z')).status).toBe('READY_TO_FINALIZE');
  });

  it('treats cancellation as terminal without requiring incident resolution', () => {
    expect(summaryService.finalizationEligibility({ status: 'cancelled', end_date: null }).status).toBe('READY_TO_FINALIZE');
  });
});
