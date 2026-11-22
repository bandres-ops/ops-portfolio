const resolveWalletQueryFixture = ({ q, scenario }) => {
  if (q.includes('SELECT wt.wallet_id'))
    return {
      rows: scenario === 'wallet_missing' ? [] : [{ wallet_id: 'wallet-1', organization_id: 'org-1' }],
    };
  if (q.includes('SELECT id FROM wallets')) return { rows: [{ id: 'wallet-1' }] };
  if (q.includes('SELECT * FROM wallet_transactions'))
    return {
      rows: [
        {
          id: 'wallet-tx-1',
          amount: 100,
          reference_id: scenario === 'wallet_refund' ? 'payment-1' : 'PENDING',
        },
      ],
    };
  if (q.includes("type = 'REFUND'")) return { rows: [] };
  if (/^(UPDATE wallets|UPDATE wallet_transactions|INSERT INTO wallet_transactions)/.test(q))
    return { rows: [] };
};
module.exports = { resolveWalletQueryFixture };
