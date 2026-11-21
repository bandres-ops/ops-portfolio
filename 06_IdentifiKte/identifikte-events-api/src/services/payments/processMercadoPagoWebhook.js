const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const { ensureRegistrationQrCode } = require('../registrationQrCode');
const { queueRegistrationQrEmail } = require('../registrationEmail');
const { ensureGuestAccount } = require('../registrationCore');
const mercadoPagoService = require('../mercadoPagoService');
const { logger } = require('../../config/logger');
const crypto = require('crypto');
const { createPersistedMagicLink, deletePersistedMagicLink } = require('../magicLinkService');
const { claimWebhookReceipt, finishWebhookReceipt } = require('../providerWebhookReceiptService');
const { runWithGlobalContext } = require('../../middleware/tenantContext');
const {
  recordProviderPaymentEvent,
  recordPartialProviderRefunds,
  reconcileProviderSnapshot,
} = require('../financialLedgerService');
const { WEBHOOK_RECEIPT_DOMAINS } = require('../paymentContexts');
const { PAYMENT_TRANSITIONS, recordPaymentAutomationEvent } = require('../paymentAutomationService');
const { getOrganizationAccessToken } = require('../mercadoPagoCredentialService');
const { saveDisputeSnapshot } = require('../paymentDisputeService');
const paymentWebhookRepository = require('../../repositories/paymentWebhookRepository');
const { getRefundState, resolveWebhookState } = require('./webhookStateMachine');

const buildEventFromRegistrationRow = (row) => ({
  id: row.event_id,
  name: row.event_name,
  slug: row.event_slug,
  start_date: row.event_start_date,
  end_date: row.event_end_date,
  location: row.event_location,
  settings: row.event_settings,
});

const processMercadoPagoWebhook = async ({
  resourceId,
  eventType,
  notificationId,
  sellerUserId,
  requestId,
  body,
  correlationId,
}) => {
  return runWithGlobalContext(
    {
      actor: { type: 'internal_webhook', name: 'mercadopago-ticketing-webhook' },
      reason: 'ticketing-provider-webhook',
    },
    async () => {
      let client = null;
      let webhookReceiptId = null;
      let finishReceipt = async () => {};
      let tokenOrganizationId = null;

      try {
        const isChargeback = eventType.includes('chargeback');
        const isClaim = eventType.includes('claim');
        const isPayment = !isChargeback && !isClaim && eventType.includes('payment');

        // Phase A: claim the durable receipt and resolve the organizer token in
        // one short authorized webhook transaction. No contextual query may
        // run before BEGIN; the database wrapper applies global RLS context
        // only for this trusted provider lookup/receipt phase.
        client = await db.pool.connect();
        await client.query('BEGIN');

        const claim = await claimWebhookReceipt(
          {
            provider: 'mercadopago',
            domain: WEBHOOK_RECEIPT_DOMAINS.ticketing,
            providerEventId: notificationId || resourceId || crypto.randomUUID(),
            providerPaymentId: isPayment ? resourceId : null,
            requestId: requestId,
            eventType,
            body,
          },
          { client }
        );
        if (claim.duplicate) {
          await client.query('COMMIT');
          client.release();
          client = null;
          return { kind: 'ignored', reason: 'duplicate_webhook' };
        }
        webhookReceiptId = claim.receipt.id;
        finishReceipt = async (status, error, transactionClient = null) => {
          try {
            await finishWebhookReceipt(webhookReceiptId, status, error, { client: transactionClient });
          } catch (receiptError) {
            logger.warn(
              { err: receiptError, webhookReceiptId },
              'Unable to finalize Mercado Pago webhook receipt'
            );
          }
        };

        const mpUserId = sellerUserId;
        let sellerId = null;

        if (mpUserId) {
          const tokenRes = await paymentWebhookRepository.findSellerByUserId(client, [String(mpUserId)]);
          if (tokenRes.rows.length > 0) {
            tokenOrganizationId = tokenRes.rows[0].organization_id;
            sellerId = String(tokenRes.rows[0].mp_user_id);
          }
        }

        await client.query('COMMIT');
        client.release();
        client = null;

        if (!resourceId) {
          await finishReceipt('ignored');
          return { kind: 'ignored', reason: 'resource_id_missing' };
        }
        if (!isPayment && !isChargeback && !isClaim) {
          await finishReceipt('ignored');
          return { kind: 'ignored', reason: 'unsupported_topic' };
        }
        if (!tokenOrganizationId || !sellerId) {
          const identityError = new AppError(
            'No se pudo verificar la cuenta vendedora de la notificación.',
            503,
            'MERCADOPAGO_SELLER_IDENTITY_UNRESOLVED'
          );
          await finishReceipt('failed', identityError);
          return { kind: 'seller_unresolved', message: identityError.message, code: identityError.code };
        }
        const tenantToken = await db.withTenantTransaction(tokenOrganizationId, () =>
          getOrganizationAccessToken(tokenOrganizationId)
        );

        if (isChargeback || isClaim) {
          const dispute = isChargeback
            ? await mercadoPagoService.fetchChargeback(resourceId, tenantToken, sellerId)
            : await mercadoPagoService.fetchClaim(resourceId, tenantToken);
          let relatedPaymentId = null;
          if (isChargeback) {
            relatedPaymentId = dispute.payment_id || dispute.payments?.find((item) => item?.id)?.id || null;
          } else if (String(dispute.resource || '').toLowerCase() === 'payment' && dispute.resource_id) {
            relatedPaymentId = String(dispute.resource_id);
          }
          if (relatedPaymentId) {
            const relatedPayment = await mercadoPagoService.fetchPayment(relatedPaymentId, tenantToken);
            if (relatedPayment.collector_id != null && String(relatedPayment.collector_id) !== sellerId) {
              throw new AppError(
                'El caso corresponde a otra cuenta vendedora.',
                409,
                'MERCADOPAGO_DISPUTE_SELLER_MISMATCH'
              );
            }
          }
          client = await db.pool.connect();
          await client.query('BEGIN');
          await db.applyContext(client, { organizationId: tokenOrganizationId, scope: 'tenant' });
          await saveDisputeSnapshot({
            client,
            organizationId: tokenOrganizationId,
            caseType: isChargeback ? 'chargeback' : 'claim',
            notifiedCaseId: resourceId,
            paymentId: relatedPaymentId,
            resource: dispute,
          });
          await finishReceipt('processed', null, client);
          await client.query('COMMIT');
          return { kind: 'dispute', caseId: String(dispute.id || resourceId) };
        }

        const paymentId = resourceId;

        // Provider lookup deliberately happens after Phase A commits. A slow
        // Mercado Pago response must not hold a PostgreSQL transaction open.
        const payment = await mercadoPagoService.fetchPayment(paymentId, tenantToken);
        if (payment.collector_id != null && String(payment.collector_id) !== sellerId) {
          throw new AppError(
            'El pago pertenece a otra cuenta vendedora.',
            409,
            'MERCADOPAGO_COLLECTOR_MISMATCH'
          );
        }
        const referenceId = mercadoPagoService.getPaymentReferenceId(payment);

        if (!referenceId) {
          throw new AppError(
            'Mercado Pago no envio una referencia valida',
            400,
            'MERCADOPAGO_REFERENCE_REQUIRED'
          );
        }
        const providerRefunds = referenceId.startsWith('WALLET_')
          ? []
          : await mercadoPagoService.fetchPaymentRefunds(paymentId, tenantToken);

        // Phase B: apply the provider result and finalize the same durable
        // receipt in one short transaction.
        client = await db.pool.connect();
        await client.query('BEGIN');

        if (referenceId.startsWith('WALLET_')) {
          const walletTxId = referenceId.replace('WALLET_', '');

          try {
            // Step 1: Read the transaction WITHOUT locking to know which wallet to lock first (anti-deadlock)
            const initialTxResult = await paymentWebhookRepository.findWalletTransactionOwner(client, [
              walletTxId,
            ]);

            if (initialTxResult.rows.length === 0) {
              await client.query('ROLLBACK');
              await finishReceipt('ignored');
              return { kind: 'ignored', reason: 'wallet_tx_not_found' };
            }

            const walletId = initialTxResult.rows[0].wallet_id;
            if (
              tokenOrganizationId &&
              String(tokenOrganizationId) !== String(initialTxResult.rows[0].organization_id)
            ) {
              throw new AppError(
                'El pago no pertenece a la organizaciÃ³n esperada',
                409,
                'ORGANIZATION_MISMATCH'
              );
            }

            // Step 2: Lock wallet FIRST (anti-deadlock order: wallets -> wallet_transactions)
            await paymentWebhookRepository.lockWallet(client, [walletId]);

            // Step 3: Lock transaction SECOND
            const txResult = await paymentWebhookRepository.lockWalletTransaction(client, [walletTxId]);
            const tx = txResult.rows[0];

            const nextStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);

            // Handle Topup Approval
            if (nextStatus === 'paid' && tx.reference_id === 'PENDING') {
              await paymentWebhookRepository.setWalletTransactionReference(client, [paymentId, walletTxId]);
              await paymentWebhookRepository.creditWallet(client, [tx.amount, walletId]);
            }

            // Handle Topup Reversal / Chargeback / Refund
            // If the webhook reports refunded/charged_back, AND we already applied the funds (reference_id = paymentId)
            const terminalNegativeStates = ['refunded', 'charged_back', 'cancelled'];
            if (terminalNegativeStates.includes(nextStatus) && tx.reference_id === paymentId) {
              // Prevent double deducting by checking if we already registered a refund for this paymentId
              const refundCheck = await paymentWebhookRepository.findWalletRefund(client, [
                walletId,
                `REFUND_${paymentId}`,
              ]);

              if (refundCheck.rows.length === 0) {
                // Deduct funds from wallet (can go negative, which means they owe money)
                await paymentWebhookRepository.debitWallet(client, [tx.amount, walletId]);

                // Register compensation transaction
                await paymentWebhookRepository.insertWalletRefund(client, [
                  walletId,
                  -Math.abs(tx.amount),
                  `REFUND_${paymentId}`,
                ]);

                // Mark original transaction as reversed
                await paymentWebhookRepository.setWalletTransactionReference(client, [
                  `REVERSED_${paymentId}`,
                  walletTxId,
                ]);
              }
            } else if (terminalNegativeStates.includes(nextStatus) && tx.reference_id === 'PENDING') {
              // It failed before being paid, just mark as failed
              await paymentWebhookRepository.setWalletTransactionReference(client, [
                `FAILED_${paymentId}`,
                walletTxId,
              ]);
            }

            await finishReceipt('processed', null, client);
            await client.query('COMMIT');
            return { kind: 'wallet' };
          } catch (txErr) {
            throw txErr;
          }
        }

        const registrationId = referenceId;

        const registrationResult = await paymentWebhookRepository.lockRegistrationWithEvent(client, [
          registrationId,
        ]);

        if (registrationResult.rows.length === 0) {
          throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
        }

        const registration = registrationResult.rows[0];

        if (String(tokenOrganizationId) !== String(registration.organization_id)) {
          throw new AppError(
            'El pago no pertenece a la organizaciÃ³n esperada',
            409,
            'ORGANIZATION_MISMATCH'
          );
        }

        // The provider snapshot remains authoritative. Establish the owning
        // tenant before writing the internal audit ledger.
        await db.applyContext(client, { organizationId: registration.organization_id, scope: 'tenant' });

        // 2. Autenticidad (Metadata validation against our DB)
        if (payment.metadata?.event_id && payment.metadata.event_id !== registration.event_id) {
          throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
        }

        const nextStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);
        const currentStatus = registration.payment_status;
        const reconciliation = reconcileProviderSnapshot({ registration, payment });
        const expectedAmount = reconciliation.expectedAmount;
        const paidAmount = reconciliation.providerAmount;
        const { confirmedRefundTotal, isPartialRefund, refundEvidenceUnknown, isFullRefund } = getRefundState(
          { currentStatus, nextStatus, providerRefunds, expectedAmount }
        );

        // 3. Idempotencia: Si ya estaba pagado y el nuevo status es 'paid', abortar temprano (no error, solo 200 OK silencioso)
        if (currentStatus === 'paid' && nextStatus === 'paid' && confirmedRefundTotal <= 0) {
          await client.query('ROLLBACK');
          await finishReceipt('ignored');
          return { kind: 'ignored', reason: 'already_paid' };
        }

        // 4. Validacion de Monto y Moneda
        if (!reconciliation.matched && reconciliation.mismatches.includes('amount')) {
          throw new AppError('El monto pagado no coincide con la inscripcion', 409, 'AMOUNT_MISMATCH', {
            expectedAmount,
            paidAmount,
          });
        }

        if (reconciliation.mismatches.includes('currency')) {
          throw new AppError('La moneda de pago no coincide', 409, 'CURRENCY_MISMATCH');
        }

        if (reconciliation.mismatches.includes('event_id')) {
          throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
        }

        // Capturar fees de MP si vienen (processor_fee)
        const processorFee = reconciliation.processorFee;
        const moneyReleaseDate = payment.money_release_date
          ? new Date(payment.money_release_date).toISOString()
          : null;

        const transition = resolveWebhookState({
          currentStatus,
          nextStatus,
          isFullRefund,
          isPartialRefund,
          refundEvidenceUnknown,
        });
        if (transition.ignoredReason) {
          await client.query('ROLLBACK');
          await finishReceipt('ignored');
          return { kind: 'ignored', reason: transition.ignoredReason };
        }
        const resolvedStatus = transition.resolvedStatus;

        const paidAt = resolvedStatus === 'paid' ? registration.paid_at || new Date() : registration.paid_at;
        const providerPaymentId = String(payment.id || paymentId);

        const updatedRegistrationResult = await paymentWebhookRepository.updateRegistrationPayment(client, [
          providerPaymentId,
          resolvedStatus,
          paidAt ? new Date(paidAt).toISOString() : null,
          expectedAmount,
          registration.id,
          payment.status || '',
          processorFee,
          moneyReleaseDate,
        ]);

        const negativeTransition =
          resolvedStatus === 'refunded'
            ? PAYMENT_TRANSITIONS.REFUND
            : resolvedStatus === 'charged_back'
            ? PAYMENT_TRANSITIONS.CHARGEBACK
            : null;
        if (negativeTransition && currentStatus !== resolvedStatus) {
          await recordPaymentAutomationEvent({
            client,
            organizationId: registration.organization_id,
            eventId: registration.event_id,
            registrationId: registration.id,
            paymentId: providerPaymentId,
            transitionType: negativeTransition,
            amount:
              updatedRegistrationResult.rows[0]?.buyer_total ??
              updatedRegistrationResult.rows[0]?.ticket_price ??
              expectedAmount,
            occurredAt: new Date(),
            metadata: { source: 'mercadopago_webhook', providerEventId: notificationId || paymentId },
          });
        }

        if (resolvedStatus === 'paid') {
          const qrResult = await ensureRegistrationQrCode(client, updatedRegistrationResult.rows[0]);
          const emailRegistration = {
            ...registration,
            ...updatedRegistrationResult.rows[0],
            qr_code: qrResult.qrCode,
            qr_image_url: qrResult.qrImageUrl,
          };

          if (currentStatus !== 'paid' || !registration.qr_code) {
            const attendee = await ensureGuestAccount(
              client,
              emailRegistration.email,
              emailRegistration.full_name
            );
            const { token: magicToken, tokenHash } = await createPersistedMagicLink({
              client,
              attendeeId: attendee.id,
            });

            const emailJob = await queueRegistrationQrEmail(
              {
                registration: emailRegistration,
                event: buildEventFromRegistrationRow(registration),
                qrKey: qrResult.qrKey,
                magicToken,
              },
              { client, correlationId: correlationId }
            );
            if (!emailJob) await deletePersistedMagicLink({ client, tokenHash });
          }

          await recordProviderPaymentEvent({
            registration: updatedRegistrationResult.rows[0],
            event: buildEventFromRegistrationRow(registration),
            payment,
            providerEventId: notificationId || paymentId,
            providerPaymentId,
            resolvedStatus,
            processorFee,
            client,
          });
          if (isPartialRefund || refundEvidenceUnknown) {
            await recordPartialProviderRefunds({
              registration: updatedRegistrationResult.rows[0],
              event: buildEventFromRegistrationRow(registration),
              refunds: providerRefunds,
              providerPaymentId,
              client,
            });
          } else if (resolvedStatus === 'refunded') {
            await recordPartialProviderRefunds({
              registration: updatedRegistrationResult.rows[0],
              event: buildEventFromRegistrationRow(registration),
              refunds: providerRefunds,
              providerPaymentId,
              client,
              recordLedger: false,
              stateOverride: 'full',
            });
          }

          await finishReceipt('processed', null, client);
          await client.query('COMMIT');

          return {
            kind: 'payment',
            registrationId: registration.id,
            paymentId: String(payment.id || paymentId),
            paymentStatus: resolvedStatus,
            amount: expectedAmount,
          };
        }

        await recordProviderPaymentEvent({
          registration: updatedRegistrationResult.rows[0],
          event: buildEventFromRegistrationRow(registration),
          payment,
          providerEventId: notificationId || paymentId,
          providerPaymentId,
          resolvedStatus,
          processorFee,
          client,
        });
        if (isPartialRefund || refundEvidenceUnknown) {
          await recordPartialProviderRefunds({
            registration: updatedRegistrationResult.rows[0],
            event: buildEventFromRegistrationRow(registration),
            refunds: providerRefunds,
            providerPaymentId,
            client,
          });
        } else if (resolvedStatus === 'refunded') {
          await recordPartialProviderRefunds({
            registration: updatedRegistrationResult.rows[0],
            event: buildEventFromRegistrationRow(registration),
            refunds: providerRefunds,
            providerPaymentId,
            client,
            recordLedger: false,
            stateOverride: 'full',
          });
        }

        await finishReceipt('processed', null, client);
        await client.query('COMMIT');

        return {
          kind: 'payment',
          registrationId: registration.id,
          paymentId: String(payment.id || paymentId),
          paymentStatus: resolvedStatus,
          amount: expectedAmount,
        };
      } catch (err) {
        if (client) {
          try {
            await client.query('ROLLBACK');
          } catch {
            // Ignore rollback errors.
          }
        }

        await finishReceipt('failed', err);

        throw err;
      } finally {
        client?.release();
      }
    }
  );
};
module.exports = { processMercadoPagoWebhook };
