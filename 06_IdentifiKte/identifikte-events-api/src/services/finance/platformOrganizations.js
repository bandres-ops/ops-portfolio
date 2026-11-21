const { toNumber } = require('./financePrimitives');
const groupPlatformOrganizations = ({ organizationsResult }) => {
  const organizationGroups = new Map();
  for (const row of organizationsResult.rows) {
    const existing = organizationGroups.get(row.org_id) || [];
    existing.push(row);
    organizationGroups.set(row.org_id, existing);
  }
  const organizationRows = [...organizationGroups.values()].map((rows) => {
    const first = rows[0];
    const totalVolumeByCurrency = rows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row.total_volume),
    }));
    const platformRevenueByCurrency = rows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: Number(row.platform_revenue_unknown_count || 0) ? null : toNumber(row.platform_revenue),
    }));
    const mixedCurrencies = totalVolumeByCurrency.length > 1;
    return {
      ...first,
      currency: mixedCurrencies ? null : totalVolumeByCurrency[0]?.currency || null,
      mixedCurrencies,
      totalVolume: mixedCurrencies ? null : totalVolumeByCurrency[0]?.amount || 0,
      platformRevenue: mixedCurrencies ? null : platformRevenueByCurrency[0]?.amount ?? null,
      totalVolumeByCurrency,
      platformRevenueByCurrency,
      event_count: Math.max(...rows.map((row) => parseInt(row.event_count, 10) || 0)),
    };
  });
  return { organizationRows };
};
module.exports = { groupPlatformOrganizations };
