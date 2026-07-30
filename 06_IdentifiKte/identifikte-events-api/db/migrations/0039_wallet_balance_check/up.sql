BEGIN;
ALTER TABLE wallets ADD CONSTRAINT wallets_balance_check CHECK (balance >= 0);
COMMIT;
