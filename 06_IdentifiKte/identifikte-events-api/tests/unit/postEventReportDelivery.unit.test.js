import { describe, expect, it } from 'vitest';

const { buildEmail, escapeHtml, TEMPLATE_VERSION } = require('../../src/services/postEventReportEmailTemplate');
const { normalizeEmail, validEmail, MAX_RECIPIENTS, resolveRecipients } = require('../../src/services/postEventReportRecipientResolver');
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

  it('keeps financial totals separated by currency in email output', () => {
    const email = buildEmail({
      snapshot: {
        ...snapshot,
        report: {
          ...snapshot.report,
          finance: {
            status: 'COMPLETE',
            currencies: [
              { currency: 'ARS', ticketSalesNetMinor: 10000 },
              { currency: 'USD', ticketSalesNetMinor: 2000 },
            ],
          },
        },
      },
      recipientName: 'Owner',
    });

    expect(email.text).toContain('Finanzas (ARS): 100 ARS');
    expect(email.text).toContain('Finanzas (USD): 20 USD');
    expect(email.text).not.toContain('120');
    expect(email.html).toContain('Finanzas (ARS)');
    expect(email.html).toContain('Finanzas (USD)');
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

  it('does not treat a legacy summary attempt counter as a detailed attempt record', () => {
    const dto = serializeDelivery({ id: 'legacy-delivery', status: 'SENT', attempt_count: 1, recipient_count: 1, history_attempt_count: 0 });
    expect(dto).toMatchObject({ attemptCount: 0, summaryAttemptCount: 1, attemptHistoryAvailable: false });
    const verified = serializeDelivery({ id: 'delivery-with-history', status: 'SENT', attempt_count: 1, recipient_count: 1, history_attempt_count: 1 });
    expect(verified).toMatchObject({ attemptCount: 1, summaryAttemptCount: 1, attemptHistoryAvailable: true });
  });

  it('resolves one canonical event contact before organization fallback or owner', async () => {
    const rows = [{ settings: { contact_email: 'event@example.com', contact_name: 'Evento' }, email_settings: { contact_email: 'org@example.com' }, user_id: 'owner-1', email: 'owner@example.com', full_name: 'Owner', role: 'owner' }, { settings: null, email_settings: null, user_id: 'admin-1', email: 'admin@example.com', full_name: 'Admin', role: 'admin' }];
    const client = { query: async () => ({ rows }) };
    await expect(resolveRecipients(client, { organizationId: 'org-1', eventId: 'event-1' })).resolves.toEqual([{ recipientType: 'EVENT_CONTACT', sourceReferenceId: null, email: 'event@example.com', displayName: 'Evento' }]);
  });

  it('falls back to organization contact and then owner without mailing every admin', async () => {
    const client = { query: async () => ({ rows: [{ settings: {}, email_settings: { contact_email: 'org@example.com', contact_name: 'Organización' }, user_id: 'owner-1', email: 'owner@example.com', full_name: 'Owner', role: 'owner' }, { settings: {}, email_settings: {}, user_id: 'admin-1', email: 'admin@example.com', full_name: 'Admin', role: 'admin' }] }) };
    await expect(resolveRecipients(client, { organizationId: 'org-1', eventId: 'event-1' })).resolves.toEqual([{ recipientType: 'ORGANIZATION_CONTACT', sourceReferenceId: null, email: 'org@example.com', displayName: 'Organización' }]);
    const ownerOnlyClient = { query: async () => ({ rows: [{ settings: {}, email_settings: {}, user_id: 'owner-1', email: 'owner@example.com', full_name: 'Owner', role: 'owner' }, { settings: {}, email_settings: {}, user_id: 'admin-1', email: 'admin@example.com', full_name: 'Admin', role: 'admin' }] }) };
    await expect(resolveRecipients(ownerOnlyClient, { organizationId: 'org-1', eventId: 'event-1' })).resolves.toEqual([{ recipientType: 'ORGANIZATION_OWNER', sourceReferenceId: 'owner-1', email: 'owner@example.com', displayName: 'Owner' }]);
  });
});
