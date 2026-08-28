import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const { definition } = await import('../../src/services/connectors/slackConnector.js');
const registry = await import('../../src/services/connectorRegistry.js');

describe('Slack connector provider adapter', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => { globalThis.fetch = vi.fn(); });
  afterEach(() => { globalThis.fetch = originalFetch; });

  it('is registered with a closed credential and operation contract', () => {
    expect(registry.getConnectorDefinition('slack')).toEqual(expect.objectContaining({ key: definition.key, version: definition.version, displayName: definition.displayName }));
    expect(registry.listConnectorDefinitions()).toEqual([expect.objectContaining({ key: 'slack', displayName: 'Slack', authType: 'API_KEY', capabilities: ['messages.send'] })]);
    expect(definition.validateCredentials({ webhookUrl: 'https://hooks.slack.com/services/T000/B000/secret' })).toBe(true);
    expect(definition.validateCredentials({ webhookUrl: 'https://example.com/services/T000/B000/secret' })).toMatch(/Slack/i);
  });

  it('sends only the supported message payload and returns safe metadata', async () => {
    globalThis.fetch.mockResolvedValue({ ok: true, status: 200, headers: new Headers() });
    const result = await definition.adapter.execute({
      input: { text: 'Evento iniciado' },
      credentials: { webhookUrl: 'https://hooks.slack.com/services/T000/B000/secret' },
      signal: undefined,
    });
    expect(globalThis.fetch).toHaveBeenCalledWith('https://hooks.slack.com/services/T000/B000/secret', expect.objectContaining({ method: 'POST', body: JSON.stringify({ text: 'Evento iniciado' }) }));
    expect(result).toEqual({ metadata: { provider: 'slack', statusCode: 200 } });
  });

  it('normalizes provider failures for retry policy without exposing response bodies', async () => {
    globalThis.fetch.mockResolvedValue({ ok: false, status: 429, headers: new Headers({ 'retry-after': '3' }) });
    await expect(definition.adapter.execute({ input: { text: 'Aviso' }, credentials: { webhookUrl: 'https://hooks.slack.com/services/T000/B000/secret' } })).rejects.toMatchObject({ statusCode: 429, code: 'SLACK_RATE_LIMITED', retryAfterMs: 3000 });
  });
});
