export function deriveCollectionMetrics({ report }) {
  const summary = report?.summary || {};
  const currency = summary.currency || summary.defaultCurrency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const pendingEntries = Number(summary.ticketsPending || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const collectionBase = paidEntries + pendingEntries + refundedEntries;
  const collectionRate = collectionBase > 0 ? Number(((paidEntries / collectionBase) * 100).toFixed(1)) : 0;
  return { summary, currency, paidEntries, pendingEntries, refundedEntries, collectionBase, collectionRate };
}
export function deriveEventSummaryMetrics({ report }) {
  const summary = report?.summary || {};
  const currency = summary.currency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const checkIns = Number(summary.checkIns || 0);
  const pendingEntries = Math.max(paidEntries - checkIns, 0);
  const pendingCollection = Number(summary.pendingCollection || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const hasPendingCollection = pendingCollection > 0 || Number(summary.ticketsPending || 0) > 0;
  return {
    summary,
    currency,
    paidEntries,
    checkIns,
    pendingEntries,
    pendingCollection,
    refundedEntries,
    hasPendingCollection,
  };
}
export function deriveFinancialTooltipMetrics(payload) {
  const saldoNeto = payload.find((p) => p.dataKey === 'Saldo neto')?.value || 0;
  const adicionales = payload.find((p) => p.dataKey === 'Adicionales')?.value || 0;
  const movement = payload[0]?.payload?.Movimiento || 0;
  const reembolsado = payload[0]?.payload?.Reembolsado || 0;
  return { saldoNeto, adicionales, movement, reembolsado };
}
export function deriveOrganizationSummaryMetrics({ report }) {
  const paidEntries = Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0);
  const pendingCollection = Number(report?.summary?.pendingCollection || 0);
  const pendingEntries = Number(report?.summary?.ticketsPending || 0);
  const refundedEntries = Number(report?.summary?.ticketsRefunded || 0);
  const currency = report?.summary?.currency;
  const hasPendingCollection = pendingCollection > 0 || pendingEntries > 0;
  return { paidEntries, pendingCollection, pendingEntries, refundedEntries, currency, hasPendingCollection };
}
export function derivePageCollectionRate({ report }) {
  const totalCollectionBase =
    Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0) +
    Number(report?.summary?.ticketsPending || 0) +
    Number(report?.summary?.ticketsRefunded || 0);
  const collectionRate =
    totalCollectionBase > 0
      ? Math.round(
          (Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0) / totalCollectionBase) *
            1000
        ) / 10
      : 0;
  return { collectionRate };
}
export function derivePaymentSources({ summary }) {
  const totalSources = [
    'providerTicketsSold',
    'bankTransferTicketsSold',
    'manualTicketsSold',
    'complimentaryTickets',
  ].reduce((total, key) => total + Number(summary[key] || 0), 0);
  const sources = [
    ['Transferencia', summary.bankTransferTicketsSold],
    ['Cortesías', summary.complimentaryTickets],
    ['Mercado Pago', summary.providerTicketsSold],
    ['Manual', summary.manualTicketsSold],
  ];
  return { totalSources, sources };
}
export function deriveRevenueProgress({ summary }) {
  const projected = summary.projectedRevenue == null ? null : Number(summary.projectedRevenue);
  const actual = summary.totalIncome == null ? null : Number(summary.totalIncome);
  const projectionRate = projected > 0 && actual != null ? Math.round((actual / projected) * 100) : 0;
  return { projected, actual, projectionRate };
}
