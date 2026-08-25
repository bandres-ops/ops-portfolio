-- Additive financial audit fields. Existing ledger rows remain valid and are
-- not rewritten; legacy amount remains the historical observed amount.
ALTER TABLE financial_ledger_entries
  ADD COLUMN IF NOT EXISTS base_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS buyer_total NUMERIC(14, 2);

ALTER TABLE financial_ledger_entries
  DROP CONSTRAINT IF EXISTS financial_ledger_entry_type_check;

ALTER TABLE financial_ledger_entries
  ADD CONSTRAINT financial_ledger_entry_type_check CHECK (
    entry_type IN (
      'checkout_created',
      'payment_approved',
      'platform_fee',
      'refund',
      'chargeback',
      'cancellation',
      'manual_payment_approval',
      'reconciliation_adjustment'
    )
  );

CREATE INDEX IF NOT EXISTS idx_financial_ledger_reconciliation
  ON financial_ledger_entries (organization_id, provider, provider_payment_id, occurred_at DESC);
