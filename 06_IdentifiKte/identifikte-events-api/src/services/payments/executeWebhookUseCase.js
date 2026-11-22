const { classifyWebhookEvent } = require('./webhookStateMachine');
const { claimProviderNotification } = require('./claimProviderNotification');
const { createReceiptFinalizer } = require('./createReceiptFinalizer');
const { findWebhookSeller } = require('./findWebhookSeller');
const { resolveWebhookAdmission } = require('./resolveWebhookAdmission');
const { loadWebhookDispute } = require('./loadWebhookDispute');
const { loadWebhookProviderPayment } = require('./loadWebhookProviderPayment');
const { applyWebhookWallet } = require('./applyWebhookWallet');
const { loadWebhookRegistration } = require('./loadWebhookRegistration');
const { prepareWebhookPaymentState } = require('./prepareWebhookPaymentState');
const { resolveWebhookTransition } = require('./resolveWebhookTransition');
const { persistWebhookPayment } = require('./persistWebhookPayment');
const { queuePaidRegistrationAccess } = require('./queuePaidRegistrationAccess');
const { recordWebhookLedger } = require('./recordWebhookLedger');
const db = require('../../config/database');
const { getOrganizationAccessToken } = require('../mercadoPagoCredentialService');
const { saveDisputeSnapshot } = require('../paymentDisputeService');
const executeWebhookUseCase = async (input) => {
  let client = null;
  let finishReceipt = async () => {};
  let tokenOrganizationId = null;
  try {
    const { isChargeback, isClaim, isPayment } = classifyWebhookEvent(input.eventType);
    const request = { ...input, isChargeback, isClaim, isPayment };
    // Phase A owns the durable receipt, global lookup and transaction lifetime.
    client = await db.pool.connect();
    await client.query('BEGIN');
    const claim = await claimProviderNotification({ ...request, client });
    if (claim.duplicate) {
      await client.query('COMMIT');
      client.release();
      client = null;
      return { kind: 'ignored', reason: 'duplicate_webhook' };
    }
    finishReceipt = createReceiptFinalizer({ webhookReceiptId: claim.receipt.id });
    const seller = await findWebhookSeller({ ...request, client, tokenOrganizationId });
    tokenOrganizationId = seller.tokenOrganizationId;
    const sellerId = seller.sellerId;
    await client.query('COMMIT');
    client.release();
    client = null;
    const admission = await resolveWebhookAdmission({
      ...request,
      tokenOrganizationId,
      sellerId,
      finishReceipt,
    });
    if (admission) return admission;
    const tenantToken = await db.withTenantTransaction(tokenOrganizationId, () =>
      getOrganizationAccessToken(tokenOrganizationId)
    );
    if (isChargeback || isClaim) {
      const { dispute, relatedPaymentId } = await loadWebhookDispute({ ...request, tenantToken, sellerId });
      client = await db.pool.connect();
      await client.query('BEGIN');
      await db.applyContext(client, { organizationId: tokenOrganizationId, scope: 'tenant' });
      await saveDisputeSnapshot({
        client,
        organizationId: tokenOrganizationId,
        caseType: isChargeback ? 'chargeback' : 'claim',
        notifiedCaseId: input.resourceId,
        paymentId: relatedPaymentId,
        resource: dispute,
      });
      await finishReceipt('processed', null, client);
      await client.query('COMMIT');
      return { kind: 'dispute', caseId: String(dispute.id || input.resourceId) };
    }
    // External provider I/O happens between transactions, as in the original flow.
    const provider = await loadWebhookProviderPayment({ ...request, tenantToken, sellerId });
    client = await db.pool.connect();
    await client.query('BEGIN');
    if (provider.referenceId.startsWith('WALLET_')) {
      const result = await applyWebhookWallet({ ...provider, client, tokenOrganizationId });
      if (result.kind === 'ignored') {
        await client.query('ROLLBACK');
        await finishReceipt('ignored');
        return result;
      }
      await finishReceipt('processed', null, client);
      await client.query('COMMIT');
      return result;
    }
    const registration = await loadWebhookRegistration({ ...provider, client, tokenOrganizationId });
    const state = prepareWebhookPaymentState({ ...provider, registration });
    if (state.currentStatus === 'paid' && state.nextStatus === 'paid' && state.confirmedRefundTotal <= 0) {
      await client.query('ROLLBACK');
      await finishReceipt('ignored');
      return { kind: 'ignored', reason: 'already_paid' };
    }
    const decision = resolveWebhookTransition({ ...provider, ...state });
    if (decision.transition.ignoredReason) {
      await client.query('ROLLBACK');
      await finishReceipt('ignored');
      return { kind: 'ignored', reason: decision.transition.ignoredReason };
    }
    const context = { ...input, ...provider, ...state, ...decision, registration, client };
    const persisted = await persistWebhookPayment(context);
    const effects = { ...context, ...persisted };
    if (persisted.resolvedStatus === 'paid') await queuePaidRegistrationAccess(effects);
    await recordWebhookLedger(effects);
    await finishReceipt('processed', null, client);
    await client.query('COMMIT');
    return {
      kind: 'payment',
      registrationId: registration.id,
      paymentId: String(provider.payment.id || provider.paymentId),
      paymentStatus: persisted.resolvedStatus,
      amount: state.expectedAmount,
    };
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* Preserve the original error. */
      }
    }
    await finishReceipt('failed', err);
    throw err;
  } finally {
    client?.release();
  }
};
module.exports = { executeWebhookUseCase };
