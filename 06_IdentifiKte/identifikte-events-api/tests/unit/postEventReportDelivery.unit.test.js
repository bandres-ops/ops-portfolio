import { describe, expect, it } from 'vitest';

const { buildEmail, escapeHtml, TEMPLATE_VERSION } = require('../../src/services/postEventReportEmailTemplate');
const { normalizeEmail, validEmail, MAX_RECIPIENTS } = require('../../src/services/postEventReportRecipientResolver');
const { backoffMs, serializeDelivery } = require('../../src/services/postEventReportDeliveryService');

const snapshot = {
  eventId: 'event-1',
  event: { name: '<Evento>', timezone: 'UTC', currency: 'ARS' },
  branding: { theme: { brand: { primary: '#00E887' } } },
  report: {
    registration: { eligible: 12 },
    attendance: { attendanceRate: 0.5, checkinPeak: { peakCount: 4, bucketMinutes: 15 } },
    finance: { status: 'PARTIAL', currencies: [] },
  },
};

describe('post-event report delivery', () => {
  it('normalizes and validates bounded recipient addresses', () => {
    expect(normalizeEmail('  OWNER@EXAMPLE.COM ')).toBe('owner@example.com');
    expect(validEmail('owner@example.com')).toBe(true);
    expect(validEmail('owner@example.com\nBcc: attacker@example.com')).toBe(false);
    expect(MAX_RECIPIENTS).toBe(10);
  });

  it('renders only safe snapshot content and an authenticated admin link', () => {
    const email = buildEmail({ snapshot, recipientName: '<Admin>' });
    expect(email.templateVersion).toBe(TEMPLATE_VERSION);
    expect(email.html).toContain('&lt;Evento&gt;');
    expect(email.html).not.toContain('<Evento>');
    expect(email.html).toContain('/event/event-1/reports?tab=post-event');
    expect(email.html).not.toContain('secret-report-field');
  });

  it('escapes HTML and applies bounded exponential retry backoff', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(99)).toBe(3_600_000);
  });

  it('serializes delivery history without report payload or storage secrets', () => {
    const dto = serializeDelivery({ id: 'delivery-1', event_id: 'event-1', report_snapshot_id: 'snapshot-1', status: 'SENT', subject_snapshot: 'Informe', template_version: TEMPLATE_VERSION, recipient_count: 1 });
    expect(dto).toMatchObject({ id: 'delivery-1', eventId: 'event-1', status: 'SENT' });
    expect(dto).not.toHaveProperty('reportData');
    expect(dto).not.toHaveProperty('html');
    expect(dto).not.toHaveProperty('secret');
  });
});
