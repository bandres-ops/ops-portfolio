import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { classifyScannerCode, normalizeScannerCode } = require('../../src/services/scannerQrParser');

describe('scanner QR namespace parser', () => {
  it('removes only the known wrapper and preserves the payload', () => {
    expect(normalizeScannerCode('identifikte:idk:p1:abc')).toBe('idk:p1:abc');
    expect(normalizeScannerCode('  IDENTIFIKTE:idk:v1:event:registration:sig  ')).toBe('idk:v1:event:registration:sig');
  });

  it('distinguishes permanent and registration QR namespaces without changing payloads', () => {
    expect(classifyScannerCode(`idk:p1:${'a'.repeat(64)}`)).toEqual({ type: 'participant', token: 'a'.repeat(64) });
    expect(classifyScannerCode('idk:v1:event:registration:signature')).toEqual({ type: 'registration' });
    expect(classifyScannerCode('idk:v2:event:registration:2:signature')).toEqual({ type: 'registration' });
  });

  it('keeps malformed p1 payloads in the p1 namespace and rejects cashless IDs as unknown', () => {
    expect(classifyScannerCode('idk:p1:too-short')).toEqual({ type: 'participant', malformed: true });
    expect(classifyScannerCode('123e4567-e89b-12d3-a456-426614174000')).toEqual({ type: 'unknown' });
  });
});
