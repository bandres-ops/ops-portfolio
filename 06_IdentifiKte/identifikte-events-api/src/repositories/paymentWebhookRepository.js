// Use the caller's transaction and locks. This repository never connects, commits or rolls back.
const findSellerByUserId = (client, values) =>
  client.query('SELECT organization_id, mp_user_id FROM billing_details WHERE mp_user_id = $1', values);

const findWalletTransactionOwner = (client, values) =>
  client.query(
    `SELECT wt.wallet_id, e.organization_id
           FROM wallet_transactions wt
           INNER JOIN wallets w ON w.id = wt.wallet_id
           INNER JOIN events_base e ON e.id = w.event_id
           WHERE wt.id = $1`,
    values
  );

const lockWallet = (client, values) =>
  client.query(`SELECT id FROM wallets WHERE id = $1 FOR UPDATE`, values);

const lockWalletTransaction = (client, values) =>
  client.query(`SELECT * FROM wallet_transactions WHERE id = $1 FOR UPDATE`, values);

const setWalletTransactionReference = (client, values) =>
  client.query(`UPDATE wallet_transactions SET reference_id = $1 WHERE id = $2`, values);

const creditWallet = (client, values) =>
  client.query(`UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE id = $2`, values);

const findWalletRefund = (client, values) =>
  client.query(
    `SELECT id FROM wallet_transactions WHERE wallet_id = $1 AND reference_id = $2 AND type = 'REFUND'`,
    values
  );

const debitWallet = (client, values) =>
  client.query(`UPDATE wallets SET balance = balance - $1, updated_at = NOW() WHERE id = $2`, values);

const insertWalletRefund = (client, values) =>
  client.query(
    `INSERT INTO wallet_transactions (wallet_id, type, amount, description, reference_id)
               VALUES ($1, 'REFUND', $2, 'Reverso de recarga por contracargo/reembolso', $3)`,
    values
  );

const lockRegistrationWithEvent = (client, values) =>
  client.query(
    `
        SELECT
          r.*,
          e.slug AS event_slug,
          e.name AS event_name,
          e.start_date AS event_start_date,
          e.end_date AS event_end_date,
          e.location AS event_location,
          e.settings AS event_settings
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        WHERE r.id = $1
        FOR UPDATE
      `,
    values
  );

const updateRegistrationPayment = (client, values) =>
  client.query(
    `
        UPDATE registrations_base
        SET payment_id = $1,
            provider_payment_id = $1,
            payment_status = $2::varchar(50),
            paid_at = $3::timestamp without time zone,
            payment_approved_at = $3::timestamp with time zone,
            ticket_price = COALESCE(ticket_price, $4),
            buyer_total = COALESCE(buyer_total, $4),
            additional_data = jsonb_set(
              CASE
                WHEN $2::varchar(50) = 'refunded' AND COALESCE(additional_data, '{}'::jsonb) ? 'refund_request'
                  THEN jsonb_set(COALESCE(additional_data, '{}'::jsonb), '{refund_request,status}', to_jsonb('completed'::text), true)
                ELSE COALESCE(additional_data, '{}'::jsonb)
              END,
              '{mp_status}', to_jsonb($6::text)
            ),
            processor_fee = COALESCE(processor_fee, $7),
            money_release_date = COALESCE(money_release_date, $8),
            updated_at = NOW(),
            qr_code = CASE WHEN $2::varchar(50) IN ('refunded', 'cancelled', 'charged_back') THEN NULL ELSE qr_code END,
            qr_image_url = CASE WHEN $2::varchar(50) IN ('refunded', 'cancelled', 'charged_back') THEN NULL ELSE qr_image_url END
        WHERE id = $5
        RETURNING *
      `,
    values
  );

module.exports = {
  findSellerByUserId,
  findWalletTransactionOwner,
  lockWallet,
  lockWalletTransaction,
  setWalletTransactionReference,
  creditWallet,
  findWalletRefund,
  debitWallet,
  insertWalletRefund,
  lockRegistrationWithEvent,
  updateRegistrationPayment,
};
