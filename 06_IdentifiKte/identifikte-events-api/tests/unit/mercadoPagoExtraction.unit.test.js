import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire(import.meta.url);
const { runScenario } = require('../helpers/mercadoPagoHarness.cjs');
const { getRefundState, resolveWebhookState } = require('../../src/services/payments/webhookStateMachine');

describe('Mercado Pago extracted HTTP and transaction contracts', () => {
  it.each(['duplicate', 'already_paid', 'terminal', 'unsupported', 'missing_resource'])(
    'keeps %s harmless without QR/email changes',
    async (scenario) => {
      const result = await runScenario(scenario);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(200);
      expect(result.response).toMatchObject({ success: true, ignored: true });
      expect(
        result.trace.some((x) =>
          ['ensure_qr', 'queue_qr_email', 'resolve_participant', 'sync_profile_name'].includes(x[0])
        )
      ).toBe(false);
      expect(result.trace.filter((x) => x[0] === 'connect').length).toBe(
        result.trace.filter((x) => x[0] === 'release').length
      );
    }
  );
  it('rejects an invalid signature before connecting', async () => {
    const r = await runScenario('bad_signature');
    expect(r.status).toBe(403);
    expect(r.response.code).toBe('INVALID_SIGNATURE');
    expect(r.trace).toEqual([['verify_signature']]);
  });
  it('keeps unresolved seller HTTP errors distinct from middleware errors', async () => {
    const r = await runScenario('missing_seller');
    expect(r.status).toBe(503);
    expect(r.response.code).toBe('MERCADOPAGO_SELLER_IDENTITY_UNRESOLVED');
    expect(r.trace.some((x) => x[0] === 'fetch_payment')).toBe(false);
  });
  it.each([
    'payment',
    'partial',
    'full',
    'negative',
    'paid_pending',
    'unknown_refund',
    'wallet',
    'wallet_refund',
    'wallet_missing',
    'claim',
    'chargeback',
  ])('preserves %s transaction ownership', async (scenario) => {
    const r = await runScenario(scenario);
    expect(r.error).toBeUndefined();
    expect(r.status).toBe(200);
    expect(r.response.success).toBe(true);
    expect(r.trace.filter((x) => x[0] === 'connect').length).toBe(
      r.trace.filter((x) => x[0] === 'release').length
    );
    const provider = r.trace.findIndex((x) => x[0] === 'fetch_payment');
    expect(r.trace.slice(0, provider).some((x) => x[0] === 'sql' && x[2] === 'COMMIT')).toBe(true);
    if (['partial', 'unknown_refund', 'paid_pending'].includes(scenario))
      expect(r.response.data.paymentStatus).toBe('paid');
    if (['full', 'negative'].includes(scenario))
      expect(r.trace.some((x) => x[0] === 'ensure_qr' || x[0] === 'queue_qr_email')).toBe(false);
  });
  it('rolls back a mismatched amount without issuing or emailing a QR', async () => {
    const r = await runScenario('amount_mismatch');
    expect(r.error.code).toBe('AMOUNT_MISMATCH');
    expect(r.trace.some((x) => x[0] === 'sql' && x[2] === 'ROLLBACK')).toBe(true);
    expect(r.trace.some((x) => x[0] === 'ensure_qr' || x[0] === 'queue_qr_email')).toBe(false);
  });
  it.each(['manual', 'free', 'checkout'])(
    'preserves %s checkout responses and releases locks before external effects',
    async (scenario) => {
      const r = await runScenario(scenario);
      expect(r.error).toBeUndefined();
      expect(r.response.success).toBe(true);
      expect(r.status).toBe(scenario === 'manual' ? 200 : 201);
      expect(r.response.data.registration.participant_profile_id).toBeUndefined();
      const commit = r.trace.findIndex((x) => x[0] === 'sql' && x[2] === 'COMMIT');
      expect(commit).toBeGreaterThan(0);
      expect(r.trace[commit + 1][0]).toBe('release');
      expect(r.trace.some((x) => x[0] === 'sync_profile_name')).toBe(true);
      if (scenario === 'manual')
        expect(r.trace.some((x) => x[0] === 'ensure_qr' || x[0] === 'create_preference')).toBe(false);
      if (scenario === 'free') expect(r.response.data.registration.qr_code).toBe('qr-result');
      if (scenario === 'checkout')
        expect(r.trace.findIndex((x) => x[0] === 'create_preference')).toBeGreaterThan(commit);
    }
  );
  it('rolls back checkout failures and preserves post-commit provider error semantics', async () => {
    const coupon = await runScenario('coupon_failure');
    expect(coupon.error.code).toBe('INVALID_COUPON');
    expect(coupon.trace.some((x) => x[0] === 'sql' && x[2] === 'ROLLBACK')).toBe(true);
    const provider = await runScenario('preference_failure');
    expect(provider.error.code).toBe('MP_ERROR');
    expect(provider.trace.some((x) => x[0] === 'sql' && x[2] === 'ROLLBACK')).toBe(false);
  });
});

describe('pure webhook state machine', () => {
  it.each(['refunded', 'cancelled', 'charged_back'])(
    'never revives a terminal %s registration',
    (currentStatus) => {
      for (const nextStatus of ['paid', 'pending', 'failed'])
        expect(resolveWebhookState({ currentStatus, nextStatus })).toEqual({
          resolvedStatus: currentStatus,
          ignoredReason: 'terminal_state_immutable',
        });
    }
  );
  it('keeps partial and unconfirmed refunds paid, and applies a confirmed full refund', () => {
    for (const [refunds, expected] of [
      [[], 'paid'],
      [[{ status: 'approved', amount: 25 }], 'paid'],
      [[{ status: 'processed', amount: 100 }], 'refunded'],
    ]) {
      const input = {
        currentStatus: 'paid',
        nextStatus: 'refunded',
        providerRefunds: refunds,
        expectedAmount: 100,
      };
      expect(resolveWebhookState({ ...input, ...getRefundState(input) }).resolvedStatus).toBe(expected);
    }
  });
});
