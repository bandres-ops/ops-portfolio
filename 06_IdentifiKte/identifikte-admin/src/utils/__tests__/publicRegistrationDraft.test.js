import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acceptRegistrationAndContinue,
  clearPublicRegistrationDraft,
  loadPublicRegistrationDraft,
  PUBLIC_REGISTRATION_DRAFT_TTL_MS,
  savePublicRegistrationDraft,
} from '../publicRegistrationDraft';

const storageKey = (slug) => `identifikte_draft_${slug}`;
const registrationResponse = (data = {}) => ({ data: { data } });

describe('public registration draft persistence', () => {
  beforeEach(() => localStorage.clear());

  it('stores a versioned envelope with a 30 minute TTL', () => {
    savePublicRegistrationDraft('event-a', { full_name: 'Ada' }, [], 1_000);
    expect(JSON.parse(localStorage.getItem(storageKey('event-a')))).toEqual({
      version: 1,
      savedAt: 1_000,
      expiresAt: 1_000 + PUBLIC_REGISTRATION_DRAFT_TTL_MS,
      data: { full_name: 'Ada' },
    });
  });

  it('restores a valid draft within its TTL', () => {
    savePublicRegistrationDraft('event-a', { email: 'ada@example.test' }, [], 1_000);
    expect(loadPublicRegistrationDraft('event-a', 1_001)).toEqual({ email: 'ada@example.test' });
  });

  it('removes expired drafts without restoring them', () => {
    savePublicRegistrationDraft('event-a', { email: 'ada@example.test' }, [], 1_000);
    expect(loadPublicRegistrationDraft('event-a', 1_000 + PUBLIC_REGISTRATION_DRAFT_TTL_MS)).toEqual({});
    expect(localStorage.getItem(storageKey('event-a'))).toBeNull();
  });

  it('removes corrupt JSON and returns an empty draft', () => {
    localStorage.setItem(storageKey('event-a'), '{broken');
    expect(loadPublicRegistrationDraft('event-a')).toEqual({});
    expect(localStorage.getItem(storageKey('event-a'))).toBeNull();
  });

  it.each([
    ['unknown version', { version: 2, savedAt: 1, expiresAt: Date.now() + 1000, data: { email: 'old' } }],
    ['legacy data without a timestamp', { full_name: 'Old draft' }],
    ['invalid envelope', { version: 1, savedAt: 'yesterday', expiresAt: Date.now() + 1000, data: {} }],
  ])('removes %s and returns an empty draft', (_label, value) => {
    localStorage.setItem(storageKey('event-a'), JSON.stringify(value));
    expect(loadPublicRegistrationDraft('event-a')).toEqual({});
    expect(localStorage.getItem(storageKey('event-a'))).toBeNull();
  });

  it('does not persist files, password, token, secret, or payment fields', () => {
    savePublicRegistrationDraft('event-a', {
      full_name: 'Ada', proof: { name: 'proof.pdf' }, password: 'secret', access_token: 'token', card_number: '1234',
    }, [
      { key: 'proof', type: 'file' }, { key: 'password', type: 'password' }, { key: 'access_token', type: 'text' },
      { key: 'card_number', type: 'text' },
    ]);
    expect(JSON.parse(localStorage.getItem(storageKey('event-a'))).data).toEqual({ full_name: 'Ada' });
  });

  it('keeps drafts isolated by event slug', () => {
    savePublicRegistrationDraft('event-a', { email: 'a@example.test' });
    savePublicRegistrationDraft('event-b', { email: 'b@example.test' });
    expect(loadPublicRegistrationDraft('event-a').email).toBe('a@example.test');
    expect(loadPublicRegistrationDraft('event-b').email).toBe('b@example.test');
  });

  it('treats localStorage write and read failures as best effort', () => {
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(() => savePublicRegistrationDraft('event-a', { full_name: 'Ada' })).not.toThrow();
    setSpy.mockRestore();
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
    expect(loadPublicRegistrationDraft('event-a')).toEqual({});
    getSpy.mockRestore();
  });

  it('does not let remove failures affect successful flow completion', async () => {
    const removeSpy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
    const completed = vi.fn();
    await expect(acceptRegistrationAndContinue({
      acceptRegistration: async () => registrationResponse({ payment_status: 'paid' }),
      getCheckoutUrl: () => null,
      clearDraft: () => clearPublicRegistrationDraft('event-a'),
      redirect: vi.fn(),
      onCompleted: completed,
    })).resolves.toEqual({ checkoutUrl: null });
    expect(completed).toHaveBeenCalledOnce();
    removeSpy.mockRestore();
  });
});

describe('registration completion draft cleanup ordering', () => {
  it('clears on successful registration without checkout', async () => {
    const clearDraft = vi.fn();
    await acceptRegistrationAndContinue({ acceptRegistration: async () => registrationResponse(), getCheckoutUrl: () => null, clearDraft, redirect: vi.fn(), onCompleted: vi.fn() });
    expect(clearDraft).toHaveBeenCalledOnce();
  });

  it('preserves the draft when registration or checkout creation fails', async () => {
    const clearDraft = vi.fn();
    const operation = () => acceptRegistrationAndContinue({
      acceptRegistration: async () => { throw new Error('registration/checkout failed'); },
      getCheckoutUrl: () => null, clearDraft, redirect: vi.fn(), onCompleted: vi.fn(),
    });
    await expect(operation()).rejects.toThrow('registration/checkout failed');
    expect(clearDraft).not.toHaveBeenCalled();
  });

  it('clears before redirecting after checkout success and reload cannot recover the draft', async () => {
    localStorage.setItem(storageKey('event-a'), JSON.stringify({ version: 1, savedAt: 1, expiresAt: Date.now() + 60_000, data: { email: 'ada@example.test' } }));
    const order = [];
    await acceptRegistrationAndContinue({
      acceptRegistration: async () => registrationResponse({ checkout_url: '/checkout' }),
      getCheckoutUrl: (response) => response.data.data.checkout_url,
      clearDraft: () => { clearPublicRegistrationDraft('event-a'); order.push('clear'); },
      redirect: () => order.push('redirect'),
      onCompleted: vi.fn(),
    });
    expect(order).toEqual(['clear', 'redirect']);
    expect(loadPublicRegistrationDraft('event-a')).toEqual({});
  });
});
