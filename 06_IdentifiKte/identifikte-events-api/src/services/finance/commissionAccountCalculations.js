const { amountFor } = require('./commissionMoney');

const buildCommissionAccounts = (fees, payments) => {
  const accounts = new Map();
  const bucket = (row) => {
    const key = `${row.organization_id}:${row.currency}`;
    if (!accounts.has(key)) accounts.set(key, { organizationId: row.organization_id, currency: row.currency,
      recorded: 0n, estimated: 0n, provider: 0n, manual: 0n, reported: 0n, unresolvedCount: 0, estimatedCount: 0 });
    return accounts.get(key);
  };
  for (const row of fees) {
    const account = bucket(row);
    const estimated = BigInt(row.estimated_minor ?? (Number(row.estimated_count) > 0 ? row.amount_minor : 0));
    account.recorded += BigInt(row.amount_minor) - estimated;
    account.estimated += estimated;
    account.provider += BigInt(row.collected_minor || 0);
    account.unresolvedCount += Number(row.unknown_count || 0);
    account.estimatedCount += Number(row.estimated_count || 0);
    if (Number(row.estimated_count) > 0 && row.estimated_minor == null) account.unresolvedCount++;
  }
  for (const row of payments) {
    const account = bucket(row);
    account.manual += BigInt(row.confirmed_minor || 0);
    account.reported += BigInt(row.reported_minor || 0);
  }
  return [...accounts.values()].map((account) => {
    const net = account.recorded - account.provider - account.manual;
    const due = net > 0n ? net : 0n;
    return { organizationId: account.organizationId, currency: account.currency,
      recorded: amountFor(account.recorded), estimated: amountFor(account.estimated),
      collectedProvider: amountFor(account.provider), collectedManual: amountFor(account.manual),
      reported: amountFor(account.reported), due: amountFor(due), credit: amountFor(net < 0n ? -net : 0n),
      dueMinor: due.toString(), creditMinor: (net < 0n ? -net : 0n).toString(),
      unresolvedCount: account.unresolvedCount, estimatedCount: account.estimatedCount };
  });
};
module.exports = { buildCommissionAccounts };
