import { describe, expect, it } from 'vitest';

const { generateQrPayload, verifyQrPayload } = require('../../src/services/qrCrypto');

describe('registration QR credential generations', () => {
  it('keeps v1 compatible and creates authenticated v2 rotations', () => {
    const v1 = generateQrPayload('event-1', 'registration-1', 'test-secret');
    const v2 = generateQrPayload('event-1', 'registration-1', 'test-secret', 2);

    expect(v1).not.toBe(v2);
    expect(verifyQrPayload(v1, 'test-secret')).toMatchObject({ valid: true, generation: 1 });
    expect(verifyQrPayload(v2, 'test-secret')).toMatchObject({ valid: true, generation: 2 });
    expect(verifyQrPayload(v2.replace(':2:', ':3:'), 'test-secret').valid).toBe(false);
    expect(verifyQrPayload(v2, 'wrong-secret').valid).toBe(false);
  });
});
