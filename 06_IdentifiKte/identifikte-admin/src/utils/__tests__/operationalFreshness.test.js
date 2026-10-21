import { describe, expect, it } from 'vitest';
import { formatOperationalAge, formatOperationalTimestamp, isOperationalDataStale } from '../operationalFreshness';

describe('operational data freshness', () => {
  const now = Date.parse('2026-10-20T12:00:00Z');

  it('describes recent, old, missing, invalid, and future timestamps without implying live activity', () => {
    expect(formatOperationalAge('2026-10-20T11:59:30Z', now)).toBe('Hace menos de 1 min');
    expect(formatOperationalAge('2026-10-20T10:00:00Z', now)).toBe('Hace 2 h');
    expect(formatOperationalAge('2026-10-17T12:00:00Z', now)).toBe('Hace 3 días');
    expect(formatOperationalAge(null, now)).toBe('Sin registro');
    expect(formatOperationalAge('not-a-date', now)).toBe('Fecha no disponible');
    expect(formatOperationalAge('2026-10-20T13:00:00Z', now)).toBe('Hora no confiable');
  });

  it('marks missing and old data as stale and formats an absolute timestamp', () => {
    expect(isOperationalDataStale('2026-10-20T11:59:00Z', now)).toBe(false);
    expect(isOperationalDataStale('2026-10-20T11:30:00Z', now)).toBe(true);
    expect(isOperationalDataStale('2026-10-20T13:00:00Z', now)).toBe(true);
    expect(isOperationalDataStale(null, now)).toBe(true);
    expect(formatOperationalTimestamp('invalid')).toBe('Fecha no disponible');
    expect(formatOperationalTimestamp('2026-10-20T12:00:00Z')).toContain('20');
  });
});
