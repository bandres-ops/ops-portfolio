import { describe, expect, it } from 'vitest';

const report = require('../../src/services/postEventReportContractService');

const event = {
  id: 'event-1',
  name: 'Evento de prueba',
  organization_name: 'Organización de prueba',
  status: 'finished',
  start_date: '2026-10-03T10:00:00Z',
  end_date: '2026-10-03T18:00:00Z',
  timezone: 'America/Argentina/Buenos_Aires',
  currency: 'ARS',
  registration_mode: 'custom',
  settings: { price: 1000, timezone: 'America/Argentina/Buenos_Aires' },
};

describe('post-event report data contract v1', () => {
  it('uses explicit registration statuses and unique valid attendees', () => {
    const result = report.buildContract({
      event,
      registrations: [
        { payment_status: 'paid', checked_in: true, checked_in_at: '2026-10-03T13:02:00Z' },
        { payment_status: 'paid', checked_in: true, checked_in_at: '2026-10-03T13:04:00Z' },
        { payment_status: 'pending', checked_in: true, checked_in_at: '2026-10-03T13:05:00Z' },
        { payment_status: 'refunded', checked_in: true, checked_in_at: '2026-10-03T13:06:00Z' },
      ],
      ledgerEntries: [],
      operationalSummary: null,
      generatedAt: new Date('2026-10-04T00:00:00Z'),
    });

    expect(result.schemaVersion).toBe('post_event_report.v1');
    expect(result.registration.submitted).toBe(4);
    expect(result.registration.eligible).toBe(2);
    expect(result.attendance.uniqueCheckedInRegistrations).toBe(2);
    expect(result.attendance.eligibleRegistrations).toBe(2);
    expect(result.attendance.attendanceRate).toBe(1);
    expect(result.attendance.checkinPeak.bucketMinutes).toBe(15);
  });

  it('uses event timezone, deterministic earliest tie and null peak timestamp when empty', () => {
    const registrations = [
      { checked_in: true, checked_in_at: '2026-10-03T13:01:00Z' },
      { checked_in: true, checked_in_at: '2026-10-03T13:14:00Z' },
      { checked_in: true, checked_in_at: '2026-10-03T13:16:00Z' },
      { checked_in: true, checked_in_at: '2026-10-03T13:29:00Z' },
    ];
    const peak = report.checkinPeak(registrations, { timeZone: 'America/Argentina/Buenos_Aires' });
    expect(peak.peakCount).toBe(2);
    expect(peak.bucketStart).toBe('2026-10-03T13:00:00.000Z');
    expect(peak.bucketEnd).toBe('2026-10-03T13:15:00.000Z');
    expect(report.checkinPeak([], { timeZone: 'UTC' })).toMatchObject({ peakCount: 0, bucketStart: null, bucketEnd: null });
  });

  it('keeps finance in minor units, separates platform fees and does not mix currencies', () => {
    const result = report.buildFinance(event, [
      { entry_type: 'payment_approved', status: 'posted', currency: 'ARS', amount: 1180, base_amount: 1000 },
      { entry_type: 'payment_approved', status: 'posted', currency: 'ARS', amount: 500, base_amount: 500 },
      { entry_type: 'payment_approved', status: 'posted', currency: 'ARS', amount: 100, base_amount: 100 },
      { entry_type: 'platform_fee', status: 'posted', platform_fee_status: 'confirmed', currency: 'ARS', amount: 180, base_amount: 1000 },
      { entry_type: 'refund', status: 'posted', currency: 'ARS', amount: -500, base_amount: -500 },
      { entry_type: 'cancellation', status: 'posted', currency: 'ARS', amount: -100, base_amount: -100 },
      { entry_type: 'chargeback', status: 'posted', currency: 'USD', amount: -10, base_amount: -10 },
      { entry_type: 'payment_approved', status: 'posted', currency: 'USD', amount: 10, base_amount: 10 },
      { entry_type: 'payment_approved', status: 'failed', currency: 'ARS', amount: 9999, base_amount: 9999 },
    ], [
      { id: 'sale-1', payment_status: 'paid', currency: 'ARS', base_amount: 1000 },
      { id: 'refund-1', payment_status: 'refunded', currency: 'ARS', base_amount: 500 },
      { id: 'cancel-1', payment_status: 'cancelled', currency: 'ARS', base_amount: 100 },
      { id: 'chargeback-1', payment_status: 'chargeback', currency: 'USD', base_amount: 10 },
    ]);

    expect(result.status).toBe('COMPLETE');
    expect(result.currencies).toMatchObject([
      { currency: 'ARS', ticketSalesGrossMinor: 160000, refundsMinor: 50000, cancellationsMinor: 10000, chargebacksMinor: 0, ticketSalesNetMinor: 100000, platformFeesChargedMinor: 18000, registrationComparison: { status: 'MATCHED', registrationSalesGrossMinor: 160000, registrationSalesNetMinor: 100000 } },
      { currency: 'USD', ticketSalesGrossMinor: 1000, refundsMinor: 0, cancellationsMinor: 0, chargebacksMinor: 1000, ticketSalesNetMinor: 0, platformFeesChargedMinor: 0, registrationComparison: { status: 'MATCHED', registrationSalesGrossMinor: 1000, registrationSalesNetMinor: 0 } },
    ]);
  });

  it('does not report a requested marketplace fee as received', () => {
    const result = report.buildFinance(event, [
      { entry_type: 'payment_approved', status: 'posted', currency: 'ARS', amount: 108, base_amount: 100 },
      { entry_type: 'platform_fee', status: 'observed', platform_fee_status: 'requested', currency: 'ARS', amount: 8, base_amount: 100 },
    ], [{ id: 'sale-1', payment_status: 'paid', currency: 'ARS', base_amount: 100 }]);
    expect(result.status).toBe('PARTIAL');
    expect(result.quality).toContain('PLATFORM_FEE_RECONCILIATION_PENDING');
    expect(result.currencies[0]).toMatchObject({
      platformFeesChargedMinor: 0,
      platformFeesRequestedMinor: 800,
      platformFeesPendingReconciliationMinor: 0,
    });
  });

  it('keeps ledger and registration amounts separate when they differ', () => {
    const result = report.buildFinance(event, [
      { registration_id: 'registration-1', entry_type: 'manual_payment_approval', status: 'observed', currency: 'ARS', amount: 100, base_amount: 100 },
      { registration_id: 'registration-2', entry_type: 'cancellation', status: 'observed', currency: 'ARS', amount: -40, base_amount: -40 },
    ], [
      { id: 'registration-1', payment_status: 'paid', currency: 'ARS', base_amount: 100 },
      { id: 'registration-2', payment_status: 'refunded', currency: 'ARS', base_amount: 40 },
      { id: 'registration-3', payment_status: 'paid', currency: 'ARS', base_amount: 200 },
    ]);

    expect(result.status).toBe('PARTIAL');
    expect(result.quality).toContain('LEDGER_REGISTRATION_MISMATCH');
    expect(result.detail.reconciliationStatus).toBe('UNRECONCILED');
    expect(result.currencies).toMatchObject([{
      currency: 'ARS', ticketSalesGrossMinor: 10000, refundsMinor: 0,
      cancellationsMinor: 4000, chargebacksMinor: 0, ticketSalesNetMinor: 6000,
      platformFeesChargedMinor: 0,
      registrationComparison: { status: 'DIFFERENT', registrationSalesGrossMinor: 34000, registrationRefundsMinor: 4000, differencesMinor: { salesGross: -24000, refunds: -4000, cancellations: 4000 } },
    }]);
  });

  it('marks a ledger containing only refunds as partial instead of presenting refunds as complete net sales', () => {
    const result = report.buildFinance(event, [
      { registration_id: 'registration-refunded', entry_type: 'refund', status: 'posted', currency: 'ARS', amount: -750, base_amount: -750 },
    ], []);

    expect(result.status).toBe('PARTIAL');
    expect(result.quality).toContain('LEDGER_SALES_ORIGIN_MISSING');
    expect(result.detail.reconciliationStatus).toBe('UNRECONCILED');
    expect(result.currencies[0]).toMatchObject({ ticketSalesGrossMinor: 0, refundsMinor: 75000, ticketSalesNetMinor: -75000, registrationComparison: { status: 'DIFFERENT', ledgerRefundsMinor: 75000, registrationRefundsMinor: 0 } });
  });

  it('compares ledger and registration totals independently for each currency', () => {
    const result = report.buildFinance(event, [
      { entry_type: 'payment_approved', status: 'posted', currency: 'ARS', amount: 110, base_amount: 100 },
      { entry_type: 'refund', status: 'posted', currency: 'ARS', amount: -10, base_amount: -10 },
      { entry_type: 'payment_approved', status: 'posted', currency: 'USD', amount: 20, base_amount: 20 },
    ], [
      { id: 'a', payment_status: 'paid', currency: 'ARS', base_amount: 90 },
      { id: 'b', payment_status: 'refunded', currency: 'ARS', base_amount: 5 },
      { id: 'c', payment_status: 'paid', currency: 'USD', base_amount: 20 },
    ]);

    expect(result.status).toBe('PARTIAL');
    expect(result.detail.mismatchedCurrencies).toEqual(['ARS']);
    expect(result.currencies.find(({ currency }) => currency === 'ARS')?.registrationComparison).toMatchObject({
      ledgerSalesGrossMinor: 10000, registrationSalesGrossMinor: 9500,
      ledgerRefundsMinor: 1000, registrationRefundsMinor: 500,
      differencesMinor: { salesGross: 500, refunds: 500 },
    });
    expect(result.currencies.find(({ currency }) => currency === 'USD')?.registrationComparison.status).toBe('MATCHED');
  });

  it('waits for a finalized operational snapshot and preserves its reference', () => {
    const result = report.buildContract({
      event,
      registrations: [],
      ledgerEntries: [],
      operationalSummary: {
        status: 'FINALIZED',
        snapshot: {
          status: 'FINALIZED',
          id: 'snapshot-1',
          version: 2,
          metricSpecVersion: 'v1',
          sourceCutoffAt: '2026-10-04T00:00:00.000Z',
          qualityStatus: 'COMPLETE',
          payload: { summary: { gps: { gpsUptimeRatio: 0.91 } } },
        },
      },
      generatedAt: new Date('2026-10-04T00:00:00Z'),
    });

    expect(result.readiness).toEqual({ status: 'READY', reason: 'SOURCES_AVAILABLE' });
    expect(result.operations).toMatchObject({ snapshotId: 'snapshot-1', snapshotVersion: 2 });
    expect(result.operations.summary.gps.gpsUptimeRatio).toBe(0.91);
  });

  it('does not report upcoming events as ready and treats free registrations independently of payment', () => {
    const freeEvent = { ...event, status: 'active', registration_mode: 'free', settings: { price: 0, timezone: event.timezone } };
    const result = report.buildContract({
      event: freeEvent,
      registrations: [{ payment_status: 'pending', checked_in: false, checked_in_at: null }],
      ledgerEntries: [],
      operationalSummary: null,
      generatedAt: new Date('2026-10-02T00:00:00Z'),
    });
    expect(result.registration.eligible).toBe(1);
    expect(result.finance.status).toBe('NOT_APPLICABLE');
    expect(result.readiness.status).toBe('WAITING_FOR_EVENT_FINISH');
  });

  it('considers an active event ended only after its scheduled end and produces empty metrics', () => {
    const endedEvent = { ...event, status: 'active', end_date: '2026-10-03T18:00:00Z', registration_mode: 'free', settings: { price: 0 } };
    const result = report.buildContract({
      event: endedEvent,
      registrations: [],
      ledgerEntries: [],
      operationalSummary: { status: 'FINALIZED', snapshot: { status: 'FINALIZED', id: 'ops-empty', payload: { summary: {} } } },
      generatedAt: new Date('2026-10-05T18:00:00Z'),
    });
    expect(result.readiness.status).toBe('READY');
    expect(result.registration.eligible).toBe(0);
    expect(result.attendance.uniqueCheckedInRegistrations).toBe(0);
    expect(result.attendance.checkinPeak.peakCount).toBe(0);
    expect(result.finance.status).toBe('NOT_APPLICABLE');
  });
});
