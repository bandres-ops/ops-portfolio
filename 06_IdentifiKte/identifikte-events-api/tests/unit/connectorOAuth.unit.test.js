import { describe, expect, it } from 'vitest';
import { createPkce } from '../../src/services/connectorOAuthService.js';

describe('connector OAuth framework primitives', () => {
  it('creates a high entropy S256 PKCE pair without exposing the verifier in the challenge', () => {
    const pair = createPkce();
    expect(pair.verifier).toHaveLength(43);
    expect(pair.challenge).toHaveLength(43);
    expect(pair.challenge).not.toBe(pair.verifier);
  });
});
