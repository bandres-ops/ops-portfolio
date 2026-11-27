export default function FinancialChartLegend({ hasAddons }) {
  return (
    <div className="flex items-center justify-end gap-5 text-[11px] font-semibold text-text-secondary mb-2 md:mb-0">
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#00E887' }} />
        <span>Sube</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full bg-[#FF5A5F]" />
        <span>Baja / reembolso</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#C4F6DE' }} />
        <span>Saldo acumulado</span>
      </div>
      {hasAddons && (
        <div className="flex items-center gap-2">
          <div className="h-px w-3 bg-[#5EA6FF]" />
          <span>Adicionales</span>
        </div>
      )}
    </div>
  );
}
