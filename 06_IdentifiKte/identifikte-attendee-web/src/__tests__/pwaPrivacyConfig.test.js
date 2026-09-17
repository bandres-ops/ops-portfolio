import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const viteConfig = readFileSync(path.join(dirname, '../../vite.config.js'), 'utf8');
const serviceWorker = readFileSync(path.join(dirname, '../service-worker.js'), 'utf8');

describe('PWA privacy cache policy', () => {
  it('does not register runtime caching for authenticated attendee history', () => {
    expect(viteConfig).not.toContain('runtimeCaching');
    expect(viteConfig).not.toContain('/api/attendee/profile/history');
  });

  it('purges the known legacy private history cache on activation', () => {
    expect(serviceWorker).toContain("name === 'wallet-history-cache'");
    expect(serviceWorker).toContain('caches.delete(name)');
    expect(serviceWorker).toContain('precacheAndRoute');
  });
});
