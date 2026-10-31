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
  const instructionsClass = 'mt-4 border-t border-[#30383A] pt-4';
  const instructionLines = String(paymentInstructions || '').split(/\r?\n/);

  return (
    <div className={containerClass}>
      <div className="flex items-center justify-between gap-4 py-3">
        <span className="text-xs font-bold text-[#D5DEDA] uppercase tracking-widest">Total a pagar</span>
        <span className="text-2xl font-bold text-[#22B982]">{formatMoney(buyerTotal, currency)}</span>
      </div>

      {isLastStep && paymentInstructions && (
        <div className={`pb-2 pl-4 border-l-2 border-[#22B982] ${instructionsClass}`}>
          <h4 className="mb-3 flex items-center gap-2 text-base font-bold text-[#F5F7F6]">
            <BadgeDollarSign size={18} className="text-[#22B982]" />
            Instrucciones de pago
          </h4>
          <div className="space-y-1.5 text-base leading-relaxed text-[#D5DEDA]">
            {instructionLines.map((line, index) => {
              const labelMatch = line.match(/^(\s*[^:\n]{2,40}:)(\s*.*)$/);
              return (
                <p key={index} className={line ? '' : 'h-2'} aria-hidden={line ? undefined : 'true'}>
                  {labelMatch ? (
                    <>
                      <strong className="font-bold text-[#F5F7F6]">{labelMatch[1]}</strong>
                      {labelMatch[2]}
                    </>
                  ) : line || '\u00a0'}
                </p>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
