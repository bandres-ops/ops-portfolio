import { BadgeDollarSign } from 'lucide-react';
import { formatMoney } from '../../utils/publicEventPresentation';

export function PaymentSummary({
  buyerTotal,
  currency,
  paymentInstructions,
  isLastStep,
  embedded = false,
}) {
  const containerClass = embedded
    ? 'sm:col-span-2 border-t border-[#30383A] pt-4'
    : 'mb-6 border-y border-[#30383A] py-4';
  const instructionsClass = embedded ? 'mt-4 border-t border-[#30383A] pt-4' : 'mt-4 border-t border-[#30383A] pt-4';

  return (
    <div className={containerClass}>
      <div className="flex items-center justify-between gap-4 py-3">
        <span className="text-xs font-bold text-[#D5DEDA] uppercase tracking-widest">Total a pagar</span>
        <span className="text-2xl font-bold text-[#22B982]">{formatMoney(buyerTotal, currency)}</span>
      </div>

      {isLastStep && paymentInstructions && (
        <div className={`pb-2 ${instructionsClass}`}>
          <h4 className="flex items-center gap-2 mb-2 text-[#F5F7F6] font-semibold text-sm">
            <BadgeDollarSign size={16} className="text-[#22B982]" />
            Instrucciones de Pago
          </h4>
          <p className="whitespace-pre-wrap text-[#A7AFAC] text-sm leading-relaxed">{paymentInstructions}</p>
        </div>
      )}
    </div>
  );
}
