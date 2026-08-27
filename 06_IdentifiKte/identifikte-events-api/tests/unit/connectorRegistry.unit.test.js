import { describe, expect, it } from 'vitest';

const registry = await import('../../src/services/connectorRegistry.js');

describe('connector registry', () => {
  it('does not expose providers that are not code-defined', () => {
    expect(registry.listConnectorDefinitions()).toEqual([]);
    expect(registry.getConnectorDefinition('salesforce')).toBeNull();
  });

  it('rejects unknown providers and never accepts arbitrary configuration', () => {
    expect(() => registry.requireConnectorDefinition('unknown')).toThrowError(/no está disponible/i);
    expect(() => registry.validateConfiguration('unknown', { token: 'secret' })).toThrowError(/no está disponible/i);
  });

  it('keeps capability catalog closed', () => {
    expect(registry.CONNECTOR_CAPABILITIES).toEqual([
      'events.read',
      'registrations.read',
      'attendance.read',
      'incidents.read',
      'messages.send',
    ]);
  });
});
