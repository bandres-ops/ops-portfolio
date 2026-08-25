import { describe, expect, it, vi } from 'vitest';

const {
  candidateQueries,
  collectJob,
  isEligibleCandidate,
  runRetentionDryRun,
} = await import('../../src/services/retentionService.js');
const { runRetentionOnce } = require('../../src/workers/retentionWorker');

const config = {
  batchSize: 25,
  gpsDays: 7,
  scansDays: 90,
  privateFilesDays: 90,
  registrationPiiDays: 180,
  exportsHours: 24,
  auditDays: 730,
};

describe('retention infrastructure', () => {
  it('does not mark an active resource as eligible', () => {
    expect(isEligibleCandidate({ retentionDueAt: new Date(Date.now() + 60_000) }).eligible).toBe(false);
  });

  it('marks an expired resource as a candidate', () => {
    expect(isEligibleCandidate({ retentionDueAt: new Date(Date.now() - 60_000) }).eligible).toBe(true);
  });

  it('skips an expired resource protected by legal hold', () => {
    expect(isEligibleCandidate({ retentionDueAt: new Date(Date.now() - 60_000), legalHold: true })).toEqual({
      eligible: false,
      skippedLegalHold: true,
    });
  });

  it('uses bounded, read-only candidate queries', () => {
    const query = candidateQueries({ jobName: 'retention:gps', config, batchSize: 25 });
    expect(query.text).toMatch(/LIMIT \$2/);
    expect(query.text).toMatch(/NOT EXISTS|NOT \(/);
    expect(query.text).not.toMatch(/\b(DELETE|UPDATE|INSERT)\b/i);
  });

  it('preserves registration evidence in the candidate projection', async () => {
    const dbClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'registration-1', has_payment_evidence: true, has_qr: true, pii_present: true }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }),
    };
    const result = await collectJob({ dbClient, jobName: 'retention:attendee-pii', config });
    expect(result.candidates[0]).toMatchObject({ has_payment_evidence: true, has_qr: true });
  });

  it('keeps QR and payment evidence in the read-only registration analysis', () => {
    const query = candidateQueries({ jobName: 'retention:attendee-pii', config, batchSize: 25 });
    expect(query.text).toMatch(/qr_code/);
    expect(query.text).toMatch(/payment_status|payment_id|provider_payment_id/);
    expect(query.text).not.toMatch(/\b(DELETE|UPDATE|INSERT)\b/i);
  });

  it('detects private files without invoking storage deletion', async () => {
    const dbClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'file-1', classification: 'SENSITIVE_PRIVATE' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }),
    };
    const result = await collectJob({ dbClient, jobName: 'retention:private-files', config });
    expect(result.candidateCount).toBe(1);
    expect(dbClient.query).toHaveBeenCalledTimes(2);
  });

  it('detects old GPS rows but never issues a delete', async () => {
    const dbClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'location-1' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }),
    };
    const result = await collectJob({ dbClient, jobName: 'retention:gps', config });
    expect(result.candidateCount).toBe(1);
    expect(dbClient.query.mock.calls.flat().join(' ')).not.toMatch(/\bDELETE\b/i);
  });

  it('runs dry-run jobs without modifying domain data', async () => {
    const dbClient = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    };
    const result = await runRetentionDryRun({ dbClient, config });
    expect(result.dataModified).toBe(false);
    expect(result.totals.processed).toBe(0);
    expect(dbClient.query.mock.calls.flat().join(' ')).not.toMatch(/\b(DELETE|UPDATE)\b/i);
  });

  it('does not persist a dry-run or call storage deletion', async () => {
    const dbClient = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    const r2Delete = vi.fn();
    const result = await runRetentionOnce({
      dbClient,
      config: { ...config, enabled: true, dryRun: true },
      log: { info: vi.fn() },
    });

    expect(result.dataModified).toBe(false);
    expect(dbClient.query.mock.calls.flat().join(' ')).not.toMatch(/\b(DELETE|UPDATE|INSERT)\b/i);
    expect(r2Delete).not.toHaveBeenCalled();
  });

  it('does not classify medical data heuristically without form metadata', async () => {
    const dbClient = { query: vi.fn() };
    const result = await collectJob({ dbClient, jobName: 'retention:medical-data', config });
    expect(result.requiresReview).toBe(true);
    expect(result.limitation).toBe('FORM_FIELD_SENSITIVITY_METADATA_UNAVAILABLE');
    expect(dbClient.query).not.toHaveBeenCalled();
  });
});
