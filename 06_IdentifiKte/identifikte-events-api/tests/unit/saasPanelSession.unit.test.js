import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const panel = readFileSync(path.join(dirname, '../../public/saas-panel/index.html'), 'utf8');
const envConfig = readFileSync(path.join(dirname, '../../src/config/env.js'), 'utf8');

describe('SaaS panel session policy', () => {
  it('keeps privileged bearer tokens out of Web Storage and removes legacy values', () => {
    expect(panel).not.toMatch(/getItem\(['"]saas_token['"]\)/);
    expect(panel).not.toMatch(/setItem\(['"]saas_token['"]\)/);
    expect(panel).toMatch(/removeItem\(['"]saas_token['"]\)/);
    expect(panel).toMatch(/withCredentials:\s*true/);
    expect(panel).toMatch(/api\.post\('\/auth\/refresh'\)/);
    expect(panel).toMatch(/api\.post\('\/auth\/logout'\)/);
  });

  it('keeps refresh credentials HttpOnly and secure outside development-like environments', () => {
    expect(envConfig).toMatch(/httpOnly:\s*true/);
    expect(envConfig).toContain('Force secure cookies on staging and production');
    expect(envConfig).toMatch(/return true;/);
  });
});
