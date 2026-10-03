-- Keep SaaS invoice currency attached to the invoice. Historical rows remain
-- NULL because their currency cannot be reconstructed from organizations.currency.
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS currency VARCHAR(3);
