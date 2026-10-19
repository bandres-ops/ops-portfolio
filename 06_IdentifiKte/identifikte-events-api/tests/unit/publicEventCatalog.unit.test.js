import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createListDiscoverableEvents } = require('../../src/controllers/publicController');
const query = vi.fn();
const listDiscoverableEvents = createListDiscoverableEvents({ query });

describe('public discoverable event catalog', () => {
  beforeEach(() => query.mockReset());

  const responseFor = (req) => {
    const res = { set: vi.fn(), json: vi.fn() };
    const next = vi.fn();
    return { req, res, next };
  };

  it('returns only the public event projection with pagination and configured URL', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 'event-1', name: 'Encuentro', slug: 'encuentro-abc123', description: 'Público', start_date: '2027-02-01T12:00:00Z', end_date: '2027-02-02T12:00:00Z', location: { name: 'Plaza' }, cover_image: null, cover_url: 'https://images.example.test/cover.jpg', capacity: 20, occupied_spots: 4, price: '0', organization_name: 'Club', organization_logo: null, currency: 'ARS' }] });
    query.mockResolvedValueOnce({ rows: [{ total: 1 }] });
    const { req, res, next } = responseFor({ query: { page: '2', limit: '5', search: 'Encuentro' } });
    await listDiscoverableEvents(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][1]).toEqual(['%Encuentro%', 5, 5]);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      events: [expect.objectContaining({
        name: 'Encuentro', slug: 'encuentro-abc123', publicUrl: expect.stringContaining('/public/event/encuentro-abc123'),
        availableSpots: 16, price: 0, coverImage: 'https://images.example.test/cover.jpg', organization: { name: 'Club', logo: null },
      })], pagination: { page: 2, limit: 5, total: 1, pages: 1, hasMore: false },
    }) }));
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toMatch(/participant|email|settings|payment_methods/i);
  });

  it('rejects invalid pagination and oversized searches before querying', async () => {
    const { req, res, next } = responseFor({ query: { page: '0', limit: '1000', search: 'x'.repeat(101) } });
    await listDiscoverableEvents(req, res, next);
    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400, code: 'VALIDATION_ERROR' }));
  });
});
