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
    ? 'bg-[#121416] border border-[#22B982]/30 rounded-xl overflow-hidden shadow-sm my-4'
    : 'mb-8 bg-[#1A1E1F] border border-[#22B982]/30 rounded-2xl overflow-hidden shadow-lg';
  const instructionsClass = embedded ? 'bg-[#121416]' : 'bg-[#1A1E1F]';

  return (
    <div className={containerClass}>
      <div className="flex items-center justify-between px-6 py-5 bg-[#22B982]/5">
        <span className="text-sm font-bold text-[#F5F7F6] uppercase tracking-widest">Total a pagar</span>
        <span className="text-3xl font-black text-[#22B982]">{formatMoney(buyerTotal, currency)}</span>
      </div>

      {isLastStep && paymentInstructions && (
        <div className={`p-6 border-t border-[#30383A] ${instructionsClass}`}>
          <h4 className="flex items-center gap-2 mb-3 text-[#F5F7F6] font-bold text-xs uppercase tracking-widest">
            <BadgeDollarSign size={16} className="text-[#22B982]" />
            Instrucciones de Pago
          </h4>
          <p className="whitespace-pre-wrap text-[#A7AFAC] text-sm leading-relaxed">{paymentInstructions}</p>
        </div>
      )}
    </div>
  );
}
