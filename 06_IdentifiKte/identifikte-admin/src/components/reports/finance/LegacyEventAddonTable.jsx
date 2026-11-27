import { PlusCircle } from 'lucide-react';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
export default function LegacyEventAddonTable({ isEventView, report }) {
  return (
    isEventView &&
    report.addons?.details?.length > 0 && (
      <div className="bg-surface border border-border rounded-xl overflow-hidden mb-8 flex flex-col">
        <div className="p-5 border-b border-border-subtle bg-surface-elevated">
          <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
            <PlusCircle size={18} className="text-text-muted" />
            Estado de Adicionales
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-background border-b border-border">
              <tr>
                <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                  Opción Extra
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                  Disponibilidad
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                  Recaudado
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider hidden sm:table-cell">
                  Proyección Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {report.addons.details.map((addon, i) => {
                const hasLimit = addon.limit != null;
                const percentage =
                  hasLimit && addon.limit > 0
                    ? Math.min(100, Math.round((addon.consumed / addon.limit) * 100))
                    : 0;

                return (
                  <tr key={i} className="hover:bg-surface-hover transition-colors">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-text-primary mb-1">{addon.name}</div>
                      <span className="text-[11px] font-medium text-text-muted">
                        {formatMoney(addon.price, report?.summary?.currency)} c/u
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {hasLimit ? (
                        <div className="w-full max-w-[200px]">
                          <div className="flex justify-between text-xs mb-1.5">
                            <span className="font-semibold text-text-primary">{addon.consumed} vendidos</span>
                            <span className="text-text-muted">de {addon.limit}</span>
                          </div>
                          <div className="w-full bg-input-background rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                percentage >= 100
                                  ? 'bg-danger'
                                  : percentage >= 80
                                  ? 'bg-warning'
                                  : 'bg-brand-primary'
                              }`}
                              style={{ width: `${percentage}%` }}
                            ></div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-sm">
                          <span className="text-text-primary font-semibold">{addon.consumed}</span>
                          <span className="text-text-secondary">vendidos</span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 font-bold text-success">
                      {formatMoney(addon.income, report?.summary?.currency)}
                    </td>
                    <td className="px-5 py-4 text-text-secondary hidden sm:table-cell font-medium">
                      {hasLimit ? formatMoney(addon.projected, report?.summary?.currency) : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  );
}
