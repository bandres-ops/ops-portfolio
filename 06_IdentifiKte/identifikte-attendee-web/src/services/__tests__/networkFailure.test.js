import { describe, expect, it } from 'vitest';
import { isConnectivityFailure } from '../networkFailure';

describe('Axios connectivity failure classification', () => {
  it.each([
    ['ERR_NETWORK', { code: 'ERR_NETWORK', request: {} }],
    ['request without response', { request: {} }],
    ['network error message', new Error('Network Error')],
    ['timeout', { code: 'ECONNABORTED' }],
  ])('recognizes %s', (_label, error) => {
    expect(isConnectivityFailure(error)).toBe(true);
  });

  it.each([401, 403, 500])('does not classify HTTP %s as offline', (status) => {
    expect(isConnectivityFailure({ code: 'ERR_NETWORK', request: {}, response: { status } })).toBe(false);
  });

  it('does not infer a connectivity failure from an unrecognized error while online', () => {
    expect(isConnectivityFailure(new Error('Unexpected response'))).toBe(false);
  });
});
