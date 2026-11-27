const paymentWebhookRepository = require('../../repositories/paymentWebhookRepository');
const { AppError } = require('../../middleware/errorHandler');
const mercadoPagoService = require('../mercadoPagoService');
const applyWebhookWallet = async ({ referenceId, client, tokenOrganizationId, payment, paymentId }) => {
  const walletTxId = referenceId.replace('WALLET_', '');
  {
    // Step 1: Read the transaction WITHOUT locking to know which wallet to lock first (anti-deadlock)
    const initialTxResult = await paymentWebhookRepository.findWalletTransactionOwner(client, [walletTxId]);

    if (initialTxResult.rows.length === 0) {
      return { kind: 'ignored', reason: 'wallet_tx_not_found' };
    }

    const walletId = initialTxResult.rows[0].wallet_id;
    if (
      tokenOrganizationId &&
      String(tokenOrganizationId) !== String(initialTxResult.rows[0].organization_id)
    ) {
      throw new AppError('El pago no pertenece a la organizaciÃ³n esperada', 409, 'ORGANIZATION_MISMATCH');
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

    return { kind: 'wallet' };
  }
};
module.exports = { applyWebhookWallet };
