-- Wallets (1 per attendee per event)
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendee_id UUID NOT NULL REFERENCES attendees(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
    balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(3) NOT NULL DEFAULT 'ARS',
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, BLOCKED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(attendee_id, event_id)
);

-- Wallet Transactions (History of top-ups and spends)
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- TOPUP, SPEND, REFUND, ADJUSTMENT
    amount DECIMAL(12, 2) NOT NULL,
    description TEXT,
    reference_id VARCHAR(255), -- For MercadoPago Payment ID or POS transaction ID
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vendors (Food trucks, merchants)
CREATE TABLE IF NOT EXISTS vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- The staff user operating the vendor account
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vendor Sales (Link between wallet spends and vendors)
CREATE TABLE IF NOT EXISTS vendor_sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    wallet_transaction_id UUID NOT NULL REFERENCES wallet_transactions(id) ON DELETE CASCADE,
    amount DECIMAL(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_wallets_attendee_event ON wallets(attendee_id, event_id);
CREATE INDEX IF NOT EXISTS idx_wallet_txs_wallet ON wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_vendors_event ON vendors(event_id);
CREATE INDEX IF NOT EXISTS idx_vendors_user ON vendors(user_id);
CREATE INDEX IF NOT EXISTS idx_vendor_sales_vendor ON vendor_sales(vendor_id);
