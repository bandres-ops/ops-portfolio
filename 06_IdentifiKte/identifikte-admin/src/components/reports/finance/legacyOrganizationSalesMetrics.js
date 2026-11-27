import { buildLegacyFinanceCards } from './legacyFinanceCards.js';

export function deriveLegacyOrganizationSalesMetrics({ report }) {
  const sources = [
    ['Mercado Pago', report.summary?.providerTicketsSold],
    ['Transferencia', report.summary?.bankTransferTicketsSold],
    ['Manual', report.summary?.manualTicketsSold],
    ['Cortesías', report.summary?.complimentaryTickets],
  ];
  const totalSources = sources.reduce((total, [, value]) => total + Number(value || 0), 0);
  const paidEntries = Number(report.summary?.ticketsPaid ?? report.summary?.ticketsSold ?? 0);
  const pendingEntries = Number(report.summary?.ticketsPending || 0);
  const collectionRate =
    paidEntries + pendingEntries > 0
      ? Math.round((paidEntries / (paidEntries + pendingEntries)) * 1000) / 10
      : 0;
  const { financeCards } = buildLegacyFinanceCards({ report, collectionRate });
  return { sources, totalSources, paidEntries, pendingEntries, collectionRate, financeCards };
}
