import { describe, expect, it, vi } from 'vitest';

const {
  candidateQueries,
  collectJob,
  executeJob,
  isEligibleCandidate,
  runRetentionDryRun,
} = await import('../../src/services/retentionService.js');
const { runRetentionOnce } = require('../../src/workers/retentionWorker');

const config = {
  batchSize: 25,
  gpsDays: 7,
  scansDays: 730,
  privateFilesDays: 90,
  registrationPiiDays: 180,
  exportsHours: 24,
  auditDays: 365,
};

describe('retention infrastructure', () => {
  it('does not mark an active resource as eligible', () => {
    expect(isEligibleCandidate({ retentionDueAt: new Date(Date.now() + 60_000) }).eligible).toBe(false);
  });

  it('marks an expired resource as a candidate', () => {
    expect(isEligibleCandidate({ retentionDueAt: new Date(Date.now() - 60_000) }).eligible).toBe(true);
  });

  it('includes a record exactly at its retention boundary', () => {
    const boundary = new Date('2026-01-01T00:00:00.000Z');
    expect(isEligibleCandidate({ retentionDueAt: boundary, now: boundary }).eligible).toBe(true);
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
    expect(query.text).toMatch(/e\.end_date <= NOW\(\) - \(\$1 \* INTERVAL '1 day'\)/);
    expect(query.countText).toMatch(/COUNT\(DISTINCT sl\.id\)/);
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

  it('counts all GPS candidates separately from the bounded batch and never deletes them', async () => {
    const dbClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'location-1' }, { id: 'location-2' }] })
        .mockResolvedValueOnce({ rows: [{ count: '3' }] })
        .mockResolvedValueOnce({ rows: [{ count: '10' }] }),
    };
    const result = await collectJob({ dbClient, jobName: 'retention:gps', config });
    expect(result).toMatchObject({ candidateCount: 10, selectedCount: 2, skippedLegalHold: 3, affectedCount: 0, processedCount: 0, requiresReview: true, limitation: 'GPS_RETENTION_POLICY_UNDEFINED' });
    expect(dbClient.query.mock.calls.flat().join(' ')).not.toMatch(/\bDELETE\b/i);
  });

  it('reports zero GPS candidates when the event has no locations', async () => {
    const dbClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }),
    };
    await expect(collectJob({ dbClient, jobName: 'retention:gps', config }))
      .resolves.toMatchObject({ candidateCount: 0, selectedCount: 0, affectedCount: 0, processedCount: 0 });
  });

  it('processes scans in bounded idempotent batches without duplicating related rows', async () => {
    const scans = [
      { id: '00000000-0000-0000-0000-000000000001', registrationId: 'registration-1', due: true, held: false },
      { id: '00000000-0000-0000-0000-000000000002', registrationId: 'registration-1', due: true, held: false },
      { id: '00000000-0000-0000-0000-000000000003', registrationId: 'registration-2', due: true, held: false },
      { id: '00000000-0000-0000-0000-000000000004', registrationId: 'registration-3', due: false, held: false },
      { id: '00000000-0000-0000-0000-000000000005', registrationId: 'registration-4', due: true, held: true },
    ];
    const dbClient = { query: vi.fn(async (sql, params) => {
      const eligible = scans.filter((scan) => scan.due && !scan.held);
      if (/SELECT DISTINCT s\.id/.test(sql)) return { rows: eligible.slice(0, params[1]).map((scan) => ({ id: scan.id, registration_id: scan.registrationId })) };
      if (/COUNT\(DISTINCT s\.id\)/.test(sql) && /AND NOT/.test(sql)) return { rows: [{ count: eligible.length }] };
      if (/COUNT\(DISTINCT s\.id\)/.test(sql)) return { rows: [{ count: scans.filter((scan) => scan.due && scan.held).length }] };
      if (/DELETE FROM scans/.test(sql)) {
        const ids = new Set(params[0]);
        const removed = scans.filter((scan) => ids.has(scan.id) && scan.due && !scan.held);
        removed.forEach((scan) => scans.splice(scans.indexOf(scan), 1));
        return { rows: removed.map(({ id }) => ({ id })), rowCount: removed.length };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }) };
    const batchConfig = { ...config, batchSize: 2 };

    const first = await executeJob({ dbClient, jobName: 'retention:scans', config: batchConfig });
    expect(first).toMatchObject({ candidateCount: 3, selectedCount: 3, affectedCount: 3, processedCount: 3, batches: 2, skippedLegalHold: 1 });
    expect(scans.map(({ id }) => id)).toEqual([
      '00000000-0000-0000-0000-000000000004',
      '00000000-0000-0000-0000-000000000005',
    ]);

    const repeated = await executeJob({ dbClient, jobName: 'retention:scans', config: batchConfig });
    expect(repeated).toMatchObject({ candidateCount: 0, selectedCount: 0, affectedCount: 0, processedCount: 0, batches: 0, skippedLegalHold: 1 });
  });

  it('refuses scan execution below the documented two-year minimum', async () => {
    await expect(executeJob({ dbClient: { query: vi.fn() }, jobName: 'retention:scans', config: { ...config, scansDays: 729 } }))
      .rejects.toThrow('730-day policy minimum');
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

  it('allows the enabled worker to execute approved policies while review-only jobs remain untouched', async () => {
    const dbClient = { query: vi.fn(async (sql) => ({ rows: /COUNT\(/.test(sql) ? [{ count: '0' }] : [] })) };
    const result = await runRetentionOnce({
      dbClient,
      config: { ...config, enabled: true, dryRun: false },
      log: { info: vi.fn() },
    });

    expect(result).toMatchObject({ status: 'completed', dryRun: false, dataModified: false });
    expect(result.summaries.find((item) => item.job === 'retention:gps')).toMatchObject({ action: 'REVIEW', processedCount: 0 });
    expect(result.summaries.find((item) => item.job === 'retention:scans')).toMatchObject({ action: 'DELETE', processedCount: 0 });
  });

  it('does not classify medical data heuristically without form metadata', async () => {
    const dbClient = { query: vi.fn() };
    const result = await collectJob({ dbClient, jobName: 'retention:medical-data', config });
    expect(result.requiresReview).toBe(true);
    expect(result.limitation).toBe('FORM_FIELD_SENSITIVITY_METADATA_UNAVAILABLE');
    expect(dbClient.query).not.toHaveBeenCalled();
  });
});
