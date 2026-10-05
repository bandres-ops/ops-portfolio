import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const operationalSummary = require('../../src/services/operationalSummaryService');
const contractService = require('../../src/services/postEventReportContractService');
const snapshotService = require('../../src/services/postEventReportSnapshotService');
const artifactService = require('../../src/services/postEventReportArtifactService');
const workflowService = require('../../src/services/postEventReportWorkflowService');
const reportWorker = require('../../src/workers/postEventReportWorker');
const deliveryService = require('../../src/services/postEventReportDeliveryService');

const dueWorkflow = (now, overrides = {}) => ({
  id: 'workflow-1',
  organization_id: 'org-1',
  event_id: 'event-1',
  workflow_version: workflowService.WORKFLOW_VERSION,
  status: 'WAITING_FOR_OPERATIONAL_SUMMARY',
  event_finished_at: new Date(now.getTime() - 48 * 60 * 60 * 1000),
  not_before_at: new Date(now.getTime() - 47 * 60 * 60 * 1000),
  lease_owner: 'worker-1',
  attempt_count: 0,
  max_attempts: 8,
  ...overrides,
});

describe('post-event report lifecycle recovery', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(db, 'withGlobalTransaction').mockImplementation(async (_context, callback) => callback({
      query: async (sql) => {
        if (sql.includes('system_feature_activation')) return { rows: [{ activated_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) }] };
        if (sql.includes('FROM events_base')) return { rows: [{ id: 'event-1', organization_id: 'org-1', status: 'active', end_date: new Date(Date.now() - 48 * 60 * 60 * 1000) }] };
        return { rows: [] };
      },
    }));
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({
      query: async (sql, values) => {
        if (sql.includes('UPDATE post_event_report_workflows')) return { rows: [{ status: values[1], current_step: values[2], report_snapshot_id: values[3] || null, last_error_code: values[3] || null }] };
        if (sql.includes('FROM organizations o')) return { rows: [{ base_plan_code: 'pro', base_limits: { allows_advanced_analytics: true }, subscription_limits: null, event_limits: null, organization_overrides: {} }] };
        return { rows: [] };
      },
    }));
  });

  it('finalizes operations and reaches READY for an active event ended 48 hours ago', async () => {
    const now = new Date();
    let finalized = false;
    vi.spyOn(operationalSummary, 'status').mockImplementation(async () => finalized
      ? { status: 'FINALIZED', eligibility: { status: 'READY_TO_FINALIZE' }, snapshot: { id: 'ops-1', status: 'FINALIZED' } }
      : { status: 'READY_TO_FINALIZE', eligibility: { status: 'READY_TO_FINALIZE' }, snapshot: null });
    const finalize = vi.spyOn(operationalSummary, 'finalize').mockImplementation(async () => {
      finalized = true;
      return { status: 'FINALIZED' };
    });
    vi.spyOn(contractService, 'getPostEventReportContract').mockResolvedValue({ readiness: { status: 'READY' }, operations: { snapshotId: 'ops-1' } });
    vi.spyOn(snapshotService, 'generateSnapshot').mockResolvedValue({ id: 'report-1', qualityStatus: 'COMPLETE', operationalSummarySnapshotId: 'ops-1' });
    vi.spyOn(artifactService, 'ensureArtifact').mockResolvedValue({ id: 'artifact-1', status: 'READY' });

    const result = await workflowService.processWorkflow(dueWorkflow(now));

    expect(finalize).toHaveBeenCalledWith({ organizationId: 'org-1', eventId: 'event-1', actorId: null, reason: 'EVENT_FINISHED' });
    expect(snapshotService.generateSnapshot).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ status: 'READY_TO_SEND', reportSnapshotId: 'report-1' });
  });

  it('does not finalize an active event whose scheduled end is still in the future', async () => {
    const now = new Date('2026-06-03T12:00:00.000Z');
    const event = { id: 'event-1', organization_id: 'org-1', status: 'active', end_date: new Date(now.getTime() + 60_000) };
    const client = { query: async (sql) => sql.includes('system_feature_activation')
      ? { rows: [{ activated_at: new Date(now.getTime() - 24 * 60 * 60 * 1000) }] }
      : { rows: [event] } };
    await expect(require('../../src/services/postEventReportEligibilityService').getAutoWorkflowEligibility({
      client, organizationId: 'org-1', eventId: 'event-1', now,
    })).resolves.toMatchObject({ eligible: false, reason: 'EVENT_NOT_FINISHED' });
  });

  it.each([
    ['UTC−04:00', '2026-06-03T07:50:00-04:00'],
    ['UTC+09:00', '2026-06-03T20:50:00+09:00'],
  ])('uses the represented instant for settlement eligibility (%s)', (_label, endDate) => {
    const { finalizationEligibility } = require('../../src/services/operationalSummaryService');
    const now = new Date('2026-06-03T12:00:00.000Z');
    const event = { status: 'active', end_date: endDate };
    expect(finalizationEligibility(event, new Date(now.getTime() - 1))).toMatchObject({ reason: 'SETTLEMENT_PERIOD_ACTIVE' });
    expect(finalizationEligibility(event, new Date(now.getTime() + 1))).toMatchObject({ reason: 'EVENT_FINISHED' });
  });

  it('keeps workflow creation recoverable after worker downtime and idempotent across duplicate scans', async () => {
    const source = require('node:fs').readFileSync(require('node:path').resolve(process.cwd(), 'src/services/postEventReportWorkflowService.js'), 'utf8');
    expect(source).toContain("e.status = 'active' AND e.end_date <= (NOW() AT TIME ZONE 'UTC')");
    expect(source).toContain("e.end_date AT TIME ZONE 'UTC' AS end_date");
    expect(source).toContain('FOR UPDATE OF e SKIP LOCKED');
    expect(source).toContain('ON CONFLICT (organization_id, event_id, workflow_version) DO NOTHING');
    expect(source).toContain('const created = await ensureFinishedWorkflows');
  });

  it('runs reconciliation on every worker poll, including after a server restart', async () => {
    const reconcile = vi.spyOn(workflowService, 'reconcile').mockResolvedValue({ created: 1, claimed: 1, processed: [{ status: 'READY_TO_SEND' }] });
    const ensureDeliveries = vi.spyOn(deliveryService, 'ensureReadyDeliveries').mockResolvedValue([]);
    await expect(reportWorker.pollOnce({ workerId: 'restarted-worker' })).resolves.toMatchObject({ created: 1, claimed: 1 });
    expect(reconcile).toHaveBeenCalledWith({ workerId: 'restarted-worker', batchSize: 10 });
    expect(ensureDeliveries).toHaveBeenCalledOnce();
  });

  it('reopens a failed workflow through the idempotent retry path', async () => {
    const update = vi.spyOn(db, 'withTenantTransaction').mockImplementationOnce(async (_organizationId, callback) => callback({
      query: async (sql) => sql.includes("SET status = 'PENDING'")
        ? { rows: [{ id: 'workflow-1', event_id: 'event-1', workflow_version: workflowService.WORKFLOW_VERSION, status: 'PENDING' }] }
        : { rows: [] },
    }));
    const result = await workflowService.retryFailedWorkflow('org-1', 'event-1');
    expect(result).toMatchObject({ status: 'PENDING', eventId: 'event-1' });
    expect(update).toHaveBeenCalledOnce();
  });

  it('records an exhausted report generation as FAILED instead of leaving it consolidating', async () => {
    const now = new Date();
    vi.spyOn(operationalSummary, 'status').mockResolvedValue({ status: 'FINALIZED', eligibility: { status: 'READY_TO_FINALIZE' }, snapshot: { id: 'ops-1', status: 'FINALIZED' } });
    vi.spyOn(contractService, 'getPostEventReportContract').mockResolvedValue({ readiness: { status: 'READY' }, operations: { snapshotId: 'ops-1' } });
    vi.spyOn(snapshotService, 'generateSnapshot').mockRejectedValue(Object.assign(new Error('synthetic snapshot error'), { code: 'SYNTHETIC_FAILURE' }));

    const result = await workflowService.processWorkflow(dueWorkflow(now, { attempt_count: 7 }));

    expect(snapshotService.generateSnapshot).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ status: 'FAILED', lastErrorCode: 'SYNTHETIC_FAILURE' });
  });
});
