import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildFinanceExportBuffer } = require('../../src/services/FinanceExportService');
const { enqueueEmailJob, claimEmailJobs } = require('../../src/services/emailJobQueue');
const { claimExportJobs } = require('../../src/services/exportJobQueue');

describe('durable asynchronous processing', () => {
  it('generates export buffers without an HTTP response adapter', async () => {
    const result = await buildFinanceExportBuffer({
      report: { summary: {}, monthly: [], events: [], ticketCategories: [] },
      format: 'csv',
      eventPage: 1,
      eventLimit: 50,
    });
    expect(Buffer.isBuffer(result.buffer)).toBe(true);
    expect(result.contentType).toContain('text/csv');
  });

  it('neutralizes spreadsheet formula prefixes in user-controlled export text', async () => {
    const result = await buildFinanceExportBuffer({
      report: { summary: {}, monthly: [], events: [{ eventName: '=1+1', eventSlug: '+internal', eventStatus: '@pending' }], ticketCategories: [] },
      format: 'csv',
      eventPage: 1,
      eventLimit: 50,
    });

    const csv = result.buffer.toString('utf8');
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("'+internal");
    expect(csv).toContain("'@pending");
    expect(csv).not.toMatch(/\n=1\+1[,;]/);
  });

  it('enqueues QR/email work with an idempotency key', async () => {
    const client = { query: vi.fn(async () => ({ rows: [{ id: 'job-1', status: 'pending' }] })) };
    await enqueueEmailJob({ client, jobType: 'registration_qr', recipientEmail: 'a@test.com', organizationId: 'org-1', idempotencyKey: 'registration-qr:r-1' });
    const [sql, params] = client.query.mock.calls[0];
    expect(sql).toContain('idempotency_key');
    expect(sql).toContain('ON CONFLICT');
    expect(params).toContain('registration-qr:r-1');
  });

  it('reactivates a terminal email job when a manual resend is requested', async () => {
    const client = { query: vi.fn(async () => ({ rows: [{ id: 'job-1', status: 'pending', attempts: 0 }] })) };

    await enqueueEmailJob({
      client,
      jobType: 'registration_qr',
      recipientEmail: 'a@test.com',
      organizationId: 'org-1',
      idempotencyKey: 'registration-qr:r-1',
      resetOnConflict: true,
    });

    const [sql, params] = client.query.mock.calls[0];
    expect(sql).toContain('attempts = CASE WHEN $9 THEN 0');
    expect(sql).toContain('status = CASE WHEN $9 THEN $4');
    expect(params.at(-1)).toBe(true);
  });

  it('claims email and export jobs with leases and stale-job recovery', async () => {
    const emailClient = { query: vi.fn(async () => ({ rows: [] })) };
    await claimEmailJobs({ client: emailClient, workerId: 'email-test' });
    expect(emailClient.query.mock.calls[0][0]).toContain('FOR UPDATE SKIP LOCKED');
    expect(emailClient.query.mock.calls[0][0]).toContain('locked_at');

    const exportClient = { query: vi.fn(async () => ({ rows: [] })) };
    await claimExportJobs({ client: exportClient, workerId: 'export-test' });
    expect(exportClient.query.mock.calls[0][0]).toContain('attempts < max_attempts');
    expect(exportClient.query.mock.calls[0][0]).toContain('locked_at');
  });
});
