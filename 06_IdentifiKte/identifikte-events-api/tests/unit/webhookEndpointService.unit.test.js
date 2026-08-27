import { describe, expect, it } from 'vitest';

const service = require('../../src/services/webhookEndpointService');

describe('webhook endpoint validation', () => {
  it('accepts HTTPS and rejects unsafe URL forms', () => {
    expect(service.validateUrl('https://hooks.example.com/events')).toBe('https://hooks.example.com/events');
    expect(() => service.validateUrl('http://hooks.example.com')).toThrowError(/HTTPS/);
    expect(() => service.validateUrl('https://user:pass@hooks.example.com')).toThrowError(/credenciales/);
    expect(() => service.validateUrl('https://hooks.example.com/#secret')).toThrowError(/fragmentos/);
  });

  it('whitelists configuration fields and normalizes names', () => {
    expect(service.validateInput({ name: '  ERP  ', url: 'https://erp.example.com/hook', eventTypes: ['incident.created'] })).toMatchObject({ name: 'ERP', url: 'https://erp.example.com/hook', eventTypes: ['incident.created'] });
    expect(() => service.validateInput({ name: 'ERP', url: 'https://erp.example.com/hook', eventTypes: ['unknown'] })).toThrowError();
    expect(() => service.validateInput({ name: 'ERP', url: 'https://erp.example.com/hook', eventTypes: ['incident.created'], secret: 'client-secret' })).toThrowError(/campos no permitidos/);
  });
});
