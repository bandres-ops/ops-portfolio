import { describe, expect, it } from 'vitest';
import jwtSecrets from '../../src/config/jwtSecrets';

const { assertDistinctJwtSecrets } = jwtSecrets;

describe('JWT secret separation', () => {
  it('accepts distinct secrets', () => {
    expect(() => assertDistinctJwtSecrets({ accessSecret: 'a'.repeat(48), refreshSecret: 'b'.repeat(48) })).not.toThrow();
  });

  it('rejects identical secrets without revealing them', () => {
    const secret = 'x'.repeat(48);
    expect(() => assertDistinctJwtSecrets({ accessSecret: secret, refreshSecret: secret }))
      .toThrow('JWT access and refresh secrets must be distinct');
  });
});
