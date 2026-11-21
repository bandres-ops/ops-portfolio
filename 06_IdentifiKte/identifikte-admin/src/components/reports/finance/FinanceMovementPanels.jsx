import { financialMovementLabel } from '../../../utils/financialMovementLabels';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { formatCurrencyBreakdown } from '../../../utils/financialReportFormatting.js';
export default function FinanceMovementPanels({
  report,
  currency,
  sourceLabel,
  actual,
  summary,
  projected,
  projectionRate,
}) {
  return (
    <section className="grid gap-5 xl:grid-cols-2">
      <div className="rounded-xl border border-border bg-surface p-5 md:p-6">
        <h2 className="text-lg font-semibold text-text-primary">Pendientes y movimientos recientes</h2>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[460px] text-left text-sm">
            <thead className="border-b border-border-subtle text-text-secondary">
              <tr>
                <th className="pb-3 font-medium">Fecha</th>
                <th className="pb-3 font-medium">Estado</th>
                <th className="pb-3 text-right font-medium">Monto</th>
                <th className="pb-3 text-right font-medium">Fuente</th>
              </tr>
            </thead>
            <tbody>
              {(report?.recentMovements || []).map((movement, index) => (
                <tr
                  key={String(movement.occurredAt) + '-' + String(index)}
                  className="border-b border-border-subtle"
                >
                  <td className="py-3 text-text-secondary">
                    {movement.occurredAt
                      ? new Intl.DateTimeFormat('es-AR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                          .format(new Date(movement.occurredAt))
                          .replace('.', '')
                      : '—'}
                  </td>
                  <td className={'py-3 ' + (movement.amount < 0 ? 'text-danger' : 'text-brand-primary')}>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-current" />
                      {financialMovementLabel(movement.type)}
                    </span>
                  </td>
                  <td className="py-3 text-right font-semibold text-text-primary">
                    {formatMoney(Math.abs(movement.amount), movement.currency || currency)}
                  </td>
                  <td className="py-3 text-right text-text-secondary">
                    {sourceLabel[movement.source] ||
                      sourceLabel[movement.provider] ||
                      movement.source ||
                      movement.provider ||
                      '—'}
                  </td>
                </tr>
              ))}
              {!(report?.recentMovements || []).length && (
                <tr>
                  <td colSpan="4" className="py-8 text-center text-text-secondary">
                    Todavía no hay movimientos financieros registrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="rounded-xl border border-border bg-surface p-5 md:p-6">
        <h2 className="text-lg font-semibold text-text-primary">Proyección</h2>
        <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle">
          <div>
            <p className="text-sm text-text-secondary">Recaudado</p>
            <p className="mt-2 text-3xl font-bold text-text-primary">
              {formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, 'totalIncome')}
            </p>
          </div>
          <div className="pl-5">
            <p className="text-sm text-text-secondary">Proyectado</p>
            <p className="mt-2 text-3xl font-bold text-text-primary">
              {formatCurrencyBreakdown(projected, currency, summary.projectedTotalsByCurrency, 'amount')}
            </p>
          </div>
        </div>
        <div className="mt-7 h-4 overflow-hidden rounded-full bg-input-background">
          <div
            className="h-full rounded-full bg-brand-primary"
            style={{ width: String(Math.min(projectionRate, 100)) + '%' }}
          />
        </div>
        <p className="mt-3 text-sm text-text-secondary">
          {projected > 0 && !summary.mixedCurrencies && !summary.projectedMixedCurrencies
            ? String(projectionRate) + '% de la proyección alcanzada para este período.'
            : summary.mixedCurrencies || summary.projectedMixedCurrencies
            ? 'La proyección y los cobros se muestran por moneda.'
            : 'Configurá una capacidad y un precio para ver la proyección.'}
        </p>
      </aside>
    </section>
  );
}
