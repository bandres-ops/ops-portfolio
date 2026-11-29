const { amountFor } = require('./commissionMoney');
const { commissionMetric } = require('./platformCommissions');

const collectedRows = (rows, column) => rows.filter((row) => BigInt(row[column]) > 0n).map((row) => ({ ...row,
  amount_minor: '0', collected_minor: row[column], unknown_count: 0 }));
const accountMetric = (accounts, field) => {
  const grouped = new Map();
  for (const row of accounts) {
    const prior = grouped.get(row.currency) || { currency: row.currency, minor: 0n, unresolvedCount: 0 };
    prior.minor += BigInt(row[`${field}Minor`]);
    prior.unresolvedCount += row.unresolvedCount || 0;
    grouped.set(row.currency, prior);
  }
  const buckets = [...grouped.values()].map((row) => ({ currency: row.currency,
    amount: row.unresolvedCount ? null : amountFor(row.minor), unresolvedCount: row.unresolvedCount }));
  return { current: buckets.length > 1 ? null : buckets.length ? buckets[0].amount : 0, previous: null,
    currency: buckets.length === 1 ? buckets[0].currency : null, mixedCurrencies: buckets.length > 1,
    currencyUnavailable: buckets.some((row) => row.currency === 'UNKNOWN'),
    unresolvedCount: accounts.reduce((sum, row) => sum + (row.unresolvedCount || 0), 0),
    currentByCurrency: buckets, previousByCurrency: [], source: 'Saldo acumulado de comisiones registradas; excluye estimaciones históricas.' };
};
const addManualCommissionReport = (commissions, manual, fees) => {
  const current = fees.filter((row) => new Date(row.month) >= new Date(manual.periodStart));
  const previous = fees.filter((row) => new Date(row.month) < new Date(manual.periodStart));
  commissions.collected = commissionMetric([...current, ...collectedRows(manual.rows, 'current_minor')],
    [...previous, ...collectedRows(manual.rows, 'previous_minor')], 'collected',
    'Cobros confirmados por Mercado Pago y pagos de comisión manuales conciliados.');
  commissions.accountReceivable = accountMetric(manual.accounts, 'due');
  commissions.accountCredit = accountMetric(manual.accounts, 'credit');
  commissions.receivable.source = 'Referencia del período antes de aplicar pagos manuales; consultá el saldo acumulado registrado.';
  const organizations = new Map(commissions.organizations.map((org) => [org.orgId, org]));
  for (const account of manual.accounts) {
    if (!organizations.has(account.organizationId)) organizations.set(account.organizationId, {
      orgId: account.organizationId, orgName: account.organizationName,
      earned: commissionMetric([], [], 'amount', ''), receivable: commissionMetric([], [], 'receivable', ''),
    });
  }
  commissions.organizations = [...organizations.values()].map((org) => ({ ...org,
    collected: commissionMetric([...current.filter((row) => row.organization_id === org.orgId),
      ...collectedRows(manual.rows.filter((row) => row.organization_id === org.orgId), 'current_minor')],
    [...previous.filter((row) => row.organization_id === org.orgId),
      ...collectedRows(manual.rows.filter((row) => row.organization_id === org.orgId), 'previous_minor')], 'collected', ''),
    accountReceivable: accountMetric(manual.accounts.filter((row) => row.organizationId === org.orgId), 'due'),
    accountCredit: accountMetric(manual.accounts.filter((row) => row.organizationId === org.orgId), 'credit') }));
  return commissions;
};
module.exports = { addManualCommissionReport, accountMetric };
