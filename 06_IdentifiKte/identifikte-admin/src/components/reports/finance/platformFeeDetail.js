import { formatMoney } from '../../../utils/financialReportFormatting.js';

export function platformFeeDetail(summary = {}, currency) {
  const fees = summary.platformFees;
  if (fees?.complete) {
    const rates = fees.unknownRate || !fees.rates.length ? 'porcentaje histórico no registrado'
      : fees.rates.map((rate) => `${Number(rate).toLocaleString('es-AR')}%`).join(' / ');
    const amounts = fees.totalsByCurrency.length ? fees.totalsByCurrency : [{ currency, amount: fees.amount }];
    return `− ${rates} IdentifiKte · ${amounts.map((item) => formatMoney(item.amount, item.currency, 2)).join(' · ')}${fees.estimatedCount ? ' (incluye estimaciones históricas)' : ''}`;
  }

  const rate = Number(summary.feePercent);
  if (Number.isFinite(rate) && rate > 0) {
    const bases = summary.totalsByCurrency?.length
      ? summary.totalsByCurrency
      : [{ currency, totalIncome: summary.totalIncome }];
    const amounts = bases
      .map((item) => ({ currency: item.currency || currency, amount: (Number(item.totalIncome) || 0) * rate / 100 }))
      .filter((item) => Number.isFinite(item.amount) && item.amount > 0);
    if (amounts.length) {
      return `− ${rate.toLocaleString('es-AR')}% IdentifiKte · ${amounts.map((item) => formatMoney(item.amount, item.currency, 2)).join(' · ')}`;
    }
  }

  if (!fees) return 'Comisión IdentifiKte: importe histórico no disponible';
  return 'Comisión IdentifiKte: faltan datos históricos para completar el importe';
}
