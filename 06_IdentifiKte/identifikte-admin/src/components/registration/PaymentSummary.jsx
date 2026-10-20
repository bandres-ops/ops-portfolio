import { BadgeDollarSign } from 'lucide-react';
import { formatMoney } from '../../utils/publicEventPresentation';

export function PaymentSummary({
  totalAmount,
  appliedCoupon,
  discountAmount,
  platformFee,
  buyerTotal,
  currency,
  paymentInstructions,
  isLastStep,
  pricingMode = 'base_plus_platform_fee',
  embedded = false,
}) {
  const containerClass = embedded
    ? 'bg-[#121416] border border-[#22B982]/30 rounded-xl overflow-hidden shadow-sm my-4'
    : 'mb-8 bg-[#1A1E1F] border border-[#22B982]/30 rounded-2xl overflow-hidden shadow-lg';
  const instructionsClass = embedded ? 'bg-[#121416]' : 'bg-[#1A1E1F]';

  return (
    <div className={containerClass}>
      <div className="flex flex-col px-6 py-5 bg-[#22B982]/5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-[#A7AFAC] uppercase tracking-widest">Subtotal Entradas</span>
          <span className={`text-lg font-black ${appliedCoupon ? 'text-[#747D79] line-through' : 'text-[#F5F7F6]'}`}>
            {formatMoney(totalAmount, currency)}
          </span>
        </div>

        {appliedCoupon && (
          <div className="flex items-center justify-between mb-3 text-[#22B982]">
            <span className="text-xs font-bold uppercase tracking-widest">Descuento ({appliedCoupon.code})</span>
            <span className="text-lg font-black">- {formatMoney(discountAmount, currency)}</span>
          </div>
        )}

        {platformFee > 0 && (
          <div className="flex items-center justify-between mb-3 pt-2">
            <span className="text-xs font-bold text-[#A7AFAC] uppercase tracking-widest">Comisión IdentifiKte{pricingMode === 'final_price' ? ' (incluida)' : ''}</span>
            <span className="text-lg font-black text-[#F5F7F6]">{pricingMode === 'base_plus_platform_fee' ? '+ ' : ''}{formatMoney(platformFee, currency)}</span>
          </div>
        )}

        <div className="flex items-center justify-between mt-3 pt-4 border-t border-[#30383A]">
          <span className="text-sm font-bold text-[#F5F7F6] uppercase tracking-widest">Total a pagar</span>
          <span className="text-3xl font-black text-[#22B982]">{formatMoney(buyerTotal, currency)}</span>
        </div>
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
