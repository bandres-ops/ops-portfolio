import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const delivery = require('../../src/services/outboundWebhookDeliveryService');
const cryptoService = require('../../src/services/cryptoService');

const activeOrganization = () => ({ rows: [{ status: 'active' }] });
const entitledOrganization = () => ({ rows: [{ base_limits: { allows_outbound_webhooks: true } }] });

const clientFor = ({ organization = activeOrganization(), entitlement = entitledOrganization(), endpoint = { enabled: true } } = {}) => ({
  query: vi.fn(async (sql) => {
    if (sql.includes('SELECT status FROM organizations')) return organization;
    if (sql.includes('FROM webhook_endpoints')) return { rows: endpoint ? [endpoint] : [] };
    if (sql.includes('FROM organizations o')) return entitlement;
    if (sql.includes('SELECT id FROM webhook_deliveries')) return { rows: [{ id: 'delivery-1' }] };
    return { rows: [] };
  }),
});

describe('outbound webhook execution-time entitlement hardening', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['inactive organization', { organization: { rows: [{ status: 'suspended' }] } }, 'ORGANIZATION_INACTIVE'],
    ['lost entitlement', { entitlement: { rows: [{ base_limits: { allows_outbound_webhooks: false } }] } }, 'ENTITLEMENT_LOST'],
    ['disabled endpoint', { endpoint: { enabled: false } }, 'ENDPOINT_DISABLED'],
  ])('blocks delivery for %s before an HTTP attempt', async (_name, options, code) => {
    const client = clientFor(options);
    await expect(delivery.getExecutionBlock({ organizationId: 'org-1', endpointId: 'endpoint-1', client }))
      .resolves.toMatchObject({ code });
  });

  it('allows an active entitled organization and enabled endpoint', async () => {
    await expect(delivery.getExecutionBlock({ organizationId: 'org-1', endpointId: 'endpoint-1', client: clientFor() }))
      .resolves.toBeNull();
  });

  it('marks a claimed delivery terminal without making an HTTP request when entitlement is lost', async () => {
    const client = clientFor({ entitlement: { rows: [{ base_limits: { allows_outbound_webhooks: false } }] } });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback(client));
    const httpClient = { post: vi.fn() };
    const result = await delivery.sendDelivery({
      delivery: {
        id: 'delivery-1', organization_id: 'org-1', webhook_endpoint_id: 'endpoint-1', webhook_event_id: 'event-1',
        attempt_count: 1, target_url: 'https://hooks.example.com/webhook', payload: { id: 'evt-1' },
      },
      workerId: 'worker-1',
      httpClient,
    });

    expect(result).toMatchObject({ delivered: false, retryable: false, errorCode: 'ENTITLEMENT_LOST', outcome: 'BLOCKED' });
    expect(httpClient.post).not.toHaveBeenCalled();
    expect(client.query.mock.calls.some(([sql]) => sql.includes('UPDATE webhook_deliveries SET'))).toBe(true);
  });

  it('never follows a redirect, including one pointing to a blocked IPv6 literal', async () => {
    const client = clientFor();
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback(client));
    vi.spyOn(cryptoService, 'decrypt').mockReturnValue('webhook-secret');
    const httpClient = { post: vi.fn().mockResolvedValue({
      status: 302,
      headers: { location: 'https://[::ffff:127.0.0.1]/internal' },
      data: '',
    }) };

    const result = await delivery.sendDelivery({
      delivery: {
        id: 'delivery-1', organization_id: 'org-1', webhook_endpoint_id: 'endpoint-1', webhook_event_id: 'event-1',
        attempt_count: 1, target_url: 'https://hooks.example.com/webhook', payload: { id: 'evt-1' },
        secret_encrypted_snapshot: 'encrypted-secret',
      },
      workerId: 'worker-1',
      httpClient,
    });

    expect(httpClient.post).toHaveBeenCalledTimes(1);
    expect(httpClient.post.mock.calls[0][2]).toMatchObject({ maxRedirects: 0, lookup: delivery.safeDnsLookup });
    expect(result).toMatchObject({ delivered: false, retryable: false, errorCode: 'HTTP_302' });
  });

  it('rejects manual retry when the organization is no longer entitled', async () => {
    const client = clientFor({ entitlement: { rows: [{ base_limits: { allows_outbound_webhooks: false } }] } });
    await expect(delivery.requestManualRetry({ organizationId: 'org-1', endpointId: 'endpoint-1', deliveryId: 'delivery-1', client }))
      .rejects.toMatchObject({ code: 'ENTITLEMENT_LOST', statusCode: 403 });
    expect(client.query.mock.calls.some(([sql]) => sql.includes('UPDATE webhook_deliveries SET'))).toBe(false);
  });

  it('rejects test webhook creation when the organization is suspended', async () => {
    const client = clientFor({ organization: { rows: [{ status: 'suspended' }] } });
    await expect(delivery.createTestDelivery({
      organizationId: 'org-1', endpoint: { id: 'endpoint-1', enabled: true, url: 'https://hooks.example.com/webhook', secret_encrypted: 'ciphertext' }, createdBy: 'user-1', client,
    })).rejects.toMatchObject({ code: 'ORGANIZATION_INACTIVE', statusCode: 403 });
  });
});
