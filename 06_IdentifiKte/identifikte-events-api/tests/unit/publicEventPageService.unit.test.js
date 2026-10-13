import { describe, expect, it } from 'vitest';
import service from '../../src/services/publicEventPageService.js';
const { normalizeContent } = service;

describe('public event page content', () => {
  it('projects only the supported public page fields and applies safe defaults', () => {
    const content = normalizeContent({ publicDescription: 'Info', points: [{ id: 'p1', name: 'Salida', type: 'departure', lat: -34, lng: -58, visible: true }], contacts: [{ label: 'Emergencias', type: 'emergency', phone: '+5411', visible: true }], announcements: [{ title: 'Aviso', message: 'Horario', status: 'PUBLISHED' }] });
    expect(content.publicDescription).toBe('Info');
    expect(content.points[0]).toMatchObject({ name: 'Salida', type: 'departure', lat: -34, lng: -58 });
    expect(content.contacts[0]).toMatchObject({ label: 'Emergencias', type: 'emergency' });
    expect(content).not.toHaveProperty('participant');
  });

  it('rejects invalid coordinates, private fields and non-HTTPS images', () => {
    expect(() => normalizeContent({ points: [{ name: 'bad', type: 'other', lat: 300, lng: 0 }] })).toThrow();
    expect(() => normalizeContent({ points: [{ name: 'incomplete', type: 'other', lat: '', lng: '' }] })).toThrow();
    expect(() => normalizeContent({ participants: [] })).toThrow();
    expect(() => normalizeContent({ internalEmail: 'private@example.invalid' })).toThrow();
    expect(() => normalizeContent({ coverImage: 'http://example.test/image.png' })).toThrow();
  });
});
