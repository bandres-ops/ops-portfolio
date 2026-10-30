import { describe, expect, it } from 'vitest';
import service from '../../src/services/publicEventPageService.js';
const { normalizeContent, toPublicSnapshotDto } = service;

describe('public event page content', () => {
  it('projects only the supported public page fields and applies safe defaults', () => {
    const content = normalizeContent({ publicDescription: 'Info', points: [{ id: 'p1', name: 'Salida', type: 'departure', lat: -34, lng: -58, visible: true }], contacts: [{ label: 'Emergencias', type: 'emergency', phone: '+5411', visible: true }], announcements: [{ title: 'Aviso', message: 'Horario', status: 'PUBLISHED' }] });
    expect(content.publicDescription).toBe('Info');
    expect(content.showEndDate).toBe(false);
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

  it('keeps selected addresses and accepts uploaded same-origin cover paths', () => {
    const content = normalizeContent({
      coverImage: '/uploads/public-event-cover.webp',
      publicLocation: 'Liniers, Buenos Aires, Argentina',
      route: { origin: 'Liniers, Buenos Aires, Argentina', waypoints: [{ id: 'start', name: 'SALIDA', address: 'Liniers, Buenos Aires, Argentina', lat: -34.64, lng: -58.52 }] },
      points: [{ id: 'p1', name: 'Punto de encuentro', type: 'meeting', address: 'Estación Liniers, Buenos Aires', lat: -34.64, lng: -58.52 }],
    });
    expect(content.coverImage).toBe('/uploads/public-event-cover.webp');
    expect(content.route.waypoints[0]).toMatchObject({ id: 'start', name: 'SALIDA', address: 'Liniers, Buenos Aires, Argentina' });
    expect(content.points[0]).toMatchObject({ name: 'Punto de encuentro', address: 'Estación Liniers, Buenos Aires' });
  });

  it('makes the end date opt-in in the published public snapshot', () => {
    const content = normalizeContent({ showEndDate: true });
    expect(content.showEndDate).toBe(true);
    const page = toPublicSnapshotDto({ event: { name: 'Caminata', endDate: '2026-12-08T22:00:00Z', showEndDate: true } }, { publishedAt: new Date('2026-01-01T00:00:00Z'), publishedRevision: 1 });
    expect(page.event).toMatchObject({ endDate: '2026-12-08T22:00:00Z', showEndDate: true });
  });

  it('projects ticket prices and the add-ons note into the public page', () => {
    const page = toPublicSnapshotDto({ event: {
      name: 'Caminata', price: 12500, currency: 'ARS', hasAddons: true,
      ticketTypes: [{ id: 'general', name: 'General', description: 'Acceso', price: 12500, currency: 'ARS', privateToken: 'omit' }],
    } }, { publishedAt: new Date('2026-01-01T00:00:00Z'), publishedRevision: 1 });
    expect(page.event).toMatchObject({ price: 12500, currency: 'ARS', hasAddons: true });
    expect(page.event.ticketTypes[0]).toEqual({ id: 'general', name: 'General', description: 'Acceso', price: 12500, currency: 'ARS' });
  });
});
