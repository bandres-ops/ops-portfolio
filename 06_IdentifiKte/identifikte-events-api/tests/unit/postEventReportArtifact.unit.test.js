import { describe, expect, it } from 'vitest';

const artifact = require('../../src/services/postEventReportArtifactService');

describe('post-event report private artifacts', () => {
  it('uses a server-controlled tenant/event/snapshot storage key', () => {
    expect(artifact.artifactKey({
      organizationId: 'org-1', eventId: 'event-1', snapshotId: 'snapshot-1', artifactId: 'artifact-1',
    })).toBe('organizations/org-1/events/event-1/post-event-reports/snapshot-1/artifact-1.html');
    expect(artifact.artifactKey({ organizationId: 'org-1', eventId: 'event-1', snapshotId: 'snapshot-1', artifactId: 'artifact-1' })).not.toContain('filename');
  });

  it('does not expose storage internals in the artifact DTO', () => {
    const dto = artifact.serializeArtifact({
      id: 'artifact-1', organization_id: 'org-1', event_id: 'event-1', report_snapshot_id: 'snapshot-1',
      format: 'HTML', template_version: artifact.REPORT_TEMPLATE_VERSION, storage_provider: 'r2',
      storage_key: 'organizations/org-1/private.html', content_type: artifact.ARTIFACT_CONTENT_TYPE,
      size_bytes: 1234, checksum: 'abc', status: 'READY', created_at: '2026-08-28T00:00:00Z', ready_at: '2026-08-28T00:01:00Z',
    });
    expect(dto).toMatchObject({ id: 'artifact-1', reportSnapshotId: 'snapshot-1', status: 'READY', sizeBytes: 1234 });
    expect(dto).not.toHaveProperty('storageKey');
    expect(dto).not.toHaveProperty('storageProvider');
  });

  it('keeps one controlled HTML format and authenticated artifact states', () => {
    expect(artifact.ARTIFACT_FORMAT).toBe('HTML');
    expect(artifact.ARTIFACT_CONTENT_TYPE).toBe('text/html; charset=utf-8');
    expect(artifact.ARTIFACT_STATUS).toMatchObject({ PENDING: 'PENDING', GENERATING: 'GENERATING', READY: 'READY', FAILED: 'FAILED' });
    expect(artifact.MAX_ARTIFACT_BYTES).toBeGreaterThan(0);
  });
});
