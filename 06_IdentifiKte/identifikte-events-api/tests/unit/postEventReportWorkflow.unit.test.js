import { describe, expect, it } from 'vitest';

const workflow = require('../../src/services/postEventReportWorkflowService');
const eligibility = require('../../src/services/postEventReportEligibilityService');

describe('post-event report workflow', () => {
  it('uses a durable versioned identity and bounded exponential retry', () => {
    expect(workflow.WORKFLOW_VERSION).toBe('post-event-report-workflow.v1');
    expect(workflow.backoffMs(1)).toBe(60_000);
    expect(workflow.backoffMs(2)).toBe(120_000);
    expect(workflow.backoffMs(99)).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('serializes only safe workflow status and report references', () => {
    const result = workflow.serializeWorkflow({
      id: 'workflow-1', event_id: 'event-1', workflow_version: workflow.WORKFLOW_VERSION,
      status: 'READY_TO_SEND', current_step: 'READY_TO_SEND', event_finished_at: '2026-08-27T12:00:00Z',
      not_before_at: '2026-08-27T12:10:00Z', next_attempt_at: '2026-08-27T12:10:00Z', attempt_count: 1,
      wait_attempt_count: 2, operational_summary_snapshot_id: 'ops-1', report_snapshot_id: 'report-1',
      artifact_id: null, quality_status: 'COMPLETE', ready_at: '2026-08-27T12:20:00Z',
      created_at: '2026-08-27T12:00:00Z', updated_at: '2026-08-27T12:20:00Z',
      secret_report_payload: 'must-not-escape',
    });
    expect(result).toMatchObject({ status: 'READY_TO_SEND', reportSnapshotId: 'report-1', artifactId: null });
    expect(result).not.toHaveProperty('secretReportPayload');
  });

  it('uses a stable activation key and inclusive cutover semantics', () => {
    expect(eligibility.FEATURE_KEY).toBe('POST_EVENT_REPORT_AUTO_WORKFLOW');
    expect(eligibility.canonicalFinishTimestamp({ end_date: '2026-08-28T03:00:00Z', updated_at: '2026-08-29T00:00:00Z' })).toBe('2026-08-28T03:00:00Z');
  });

  it('rejects pre-activation events, allows the exact cutover, and fails closed without activation', async () => {
    const event = { id: 'event-1', organization_id: 'org-1', status: 'finished', end_date: '2026-08-28T03:00:00Z' };
    const clientFor = (activationAt) => ({ query: async (sql) => sql.includes('system_feature_activation') ? { rows: activationAt ? [{ activated_at: activationAt }] : [] } : { rows: [event] } });
    await expect(eligibility.getAutoWorkflowEligibility({ client: clientFor('2026-08-28T03:00:00.001Z'), organizationId: 'org-1', eventId: 'event-1' })).resolves.toMatchObject({ eligible: false, reason: 'PRE_ACTIVATION_EVENT' });
    await expect(eligibility.getAutoWorkflowEligibility({ client: clientFor('2026-08-28T03:00:00Z'), organizationId: 'org-1', eventId: 'event-1' })).resolves.toMatchObject({ eligible: true, reason: 'ELIGIBLE' });
    await expect(eligibility.getAutoWorkflowEligibility({ client: clientFor(null), organizationId: 'org-1', eventId: 'event-1' })).resolves.toMatchObject({ eligible: false, reason: 'FEATURE_NOT_ACTIVATED' });
  });
});
