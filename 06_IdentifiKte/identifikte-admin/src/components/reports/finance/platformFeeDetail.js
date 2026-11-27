import { formatMoney } from '../../../utils/financialReportFormatting.js';

export function platformFeeDetail(summary = {}, currency) {
  const fees = summary.platformFees;
  if (!fees) return 'Comisión IdentifiKte: importe histórico no disponible';
  if (!fees.complete) return 'Comisión IdentifiKte: faltan datos históricos para completar el importe';
  const rates = fees.unknownRate || !fees.rates.length ? 'porcentaje histórico no registrado'
    : fees.rates.map((rate) => `${Number(rate).toLocaleString('es-AR')}%`).join(' / ');
  const amounts = fees.totalsByCurrency.length ? fees.totalsByCurrency : [{ currency, amount: fees.amount }];
  return `− ${rates} IdentifiKte · ${amounts.map((item) => formatMoney(item.amount, item.currency, 2)).join(' · ')}${fees.estimatedCount ? ' (incluye estimaciones históricas)' : ''}`;
}
