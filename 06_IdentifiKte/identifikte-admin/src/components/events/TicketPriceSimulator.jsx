import { useMemo, useState } from 'react';
import { Calculator, Clock3, Info } from 'lucide-react';
import { CHECKOUT_PRO_TARIFF_CATALOG } from '../../config/checkoutProTariffCatalog';
import { estimateTicketPrice, PRICE_MODES, priceForTargetNet } from '../../utils/ticketPricing';

const ars = (value) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(Number(value || 0));

export default function TicketPriceSimulator({ price, onPriceChange, pricingMode, onPricingModeChange, feePercent, tariffCatalog: configuredCatalog, payoutPeriod = '10-days', onPayoutPeriodChange, estimatedRate, onEstimatedRateChange, onUseCalculatedPrice }) {
  const tariffCatalog = configuredCatalog?.options?.length ? configuredCatalog : CHECKOUT_PRO_TARIFF_CATALOG;
  const [localPeriodId, setPeriodId] = useState('10-days');
  const [localCustomRate, setCustomRate] = useState('');
  const periodId = onPayoutPeriodChange ? payoutPeriod : localPeriodId;
  const customRate = onEstimatedRateChange ? (estimatedRate ?? '') : localCustomRate;
  const [quantity, setQuantity] = useState('100');
  const [targetNet, setTargetNet] = useState('');
  const period = tariffCatalog.options.find((option) => option.id === periodId) || tariffCatalog.options[0];
  const mpRate = customRate === '' ? period.ratePercent : Number(customRate);
  const rawCommission = feePercent == null ? null : Number(feePercent);
  const commission = rawCommission !== null && Number.isFinite(rawCommission) && rawCommission >= 0 && rawCommission <= 100 ? rawCommission : null;
  const buyerTotalKnown = commission !== null || pricingMode === PRICE_MODES.FINAL;
  const rateValid = Number.isFinite(mpRate) && mpRate >= 0 && mpRate <= 100;
  const netEstimateAvailable = commission !== null && rateValid;
  const vatPercent = tariffCatalog.vatPercent;
  const quote = useMemo(() => estimateTicketPrice({
    baseAmount: price,
    feePercent: commission ?? 0,
    pricingMode,
    mpRatePercent: rateValid ? mpRate : 0,
    vatPercent,
  }), [price, commission, pricingMode, mpRate, rateValid, vatPercent]);
  const count = Math.max(0, Math.min(500000, Math.trunc(Number(quantity) || 0)));
  const targetPrice = targetNet && netEstimateAvailable ? priceForTargetNet({
    targetNet, feePercent: commission, pricingMode, mpRatePercent: mpRate,
    vatPercent: tariffCatalog.vatPercent,
  }) : null;

  return <section className="space-y-5 rounded-xl border border-border bg-background/45 p-4 sm:p-5" aria-label="Simulador de precio de entrada">
    <div>
      <h3 className="flex items-center gap-2 font-bold text-text-primary"><Calculator size={18} className="text-brand-primary"/> Precio y acreditación</h3>
      <p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">Definí cuánto paga el participante y estimá cuánto recibe tu organización. Los cargos de Mercado Pago pueden variar según tu cuenta, el medio de pago y la jurisdicción.</p>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>{pricingMode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? 'Precio base por entrada' : 'Precio final por entrada'}</span>
        <span className="flex h-11 items-center gap-2 rounded-[10px] border border-border bg-input-background px-3 text-text-muted"><span aria-hidden="true">$</span><input aria-label="Precio de entrada en ARS" type="number" min="0" max="100000000" step="0.01" value={price} onChange={(event) => onPriceChange(event.target.value)} className="w-full bg-transparent text-text-primary outline-none" /></span>
      </label>
      <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>Cómo querés mostrar el precio</span>
        <select aria-label="Modalidad de precio" value={pricingMode} onChange={(event) => onPricingModeChange(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary focus:border-brand-primary focus:outline-none">
          <option value={PRICE_MODES.FINAL}>Precio final, comisión incluida</option>
          <option value={PRICE_MODES.BASE_PLUS_PLATFORM_FEE}>Precio base + comisión IdentifiKte</option>
        </select>
      </label>
    </div>
    <p className="-mt-3 flex gap-2 text-xs leading-5 text-text-muted"><Info size={15} className="mt-0.5 shrink-0"/>{pricingMode === PRICE_MODES.FINAL
      ? 'El total del checkout coincide con el precio ingresado. La comisión de IdentifiKte y Mercado Pago se descuentan de lo que recibe la organización.'
      : 'El checkout suma la comisión contractual de IdentifiKte al precio base. Mercado Pago y la organización reciben su parte según el split del marketplace.'}</p>

    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>Disponibilidad estimada del dinero</span>
        <span className="flex items-center gap-2"><Clock3 size={15} className="text-brand-primary"/><select aria-label="Plazo de acreditación estimado" value={periodId} onChange={(event) => { (onPayoutPeriodChange || setPeriodId)(event.target.value); (onEstimatedRateChange || setCustomRate)(''); }} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary">
          {tariffCatalog.options.map((option) => <option key={option.id} value={option.id}>{option.label} · {option.ratePercent}% + IVA de referencia</option>)}
        </select></span>
      </label>
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Comisión estimada de Mercado Pago</span>
        <span className="flex h-11 items-center rounded-[10px] border border-border bg-input-background px-3"><input aria-label="Porcentaje estimado de Mercado Pago" type="number" min="0" max="100" step="0.01" value={customRate} placeholder={`${period.ratePercent}%`} onChange={(event) => (onEstimatedRateChange || setCustomRate)(event.target.value)} className="w-full bg-transparent text-text-primary outline-none"/><span className="text-text-muted">%</span></span>
      </label>
    </div>
    <p className="-mt-2 text-xs text-text-muted">Medio de cobro estimado: Checkout Pro con marketplace OAuth. Quien compra elige el medio de pago; Mercado Pago define el costo efectivo de esa operación.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Entradas estimadas</span><input aria-label="Cantidad estimada de entradas" type="number" min="0" max="500000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary"/></label>
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>¿Cuánto querés recibir neto por entrada?</span><input aria-label="Objetivo neto por entrada" type="number" min="0" max="100000000" step="0.01" value={targetNet} onChange={(event) => setTargetNet(event.target.value)} placeholder="Opcional" className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary"/></label>
    </div>
    {targetNet && <div className="rounded-lg border border-border bg-surface/70 p-3 text-sm text-text-secondary">{!netEstimateAvailable ? 'La calculadora inversa necesita la comisión del plan y una tarifa estimada válida.' : targetPrice == null ? 'No se pudo calcular un precio dentro del límite permitido.' : <><p>Precio de entrada estimado para recibir al menos {ars(targetNet)} netos: <strong className="text-text-primary">{ars(targetPrice)}</strong></p>{onUseCalculatedPrice && <button type="button" onClick={() => onUseCalculatedPrice(targetPrice)} className="mt-2 min-h-9 rounded-lg border border-brand-primary/40 px-3 text-xs font-bold text-brand-primary hover:bg-brand-primary/10">Usar este precio</button>}</>} <span className="block text-xs">Estimación basada en las tarifas seleccionadas; no garantiza la liquidación final.</span></div>}

    <div className="rounded-xl border border-brand-primary/30 bg-brand-primary/[0.07] p-4 sm:p-5">
      <p className="text-xs font-semibold text-text-secondary">EL PARTICIPANTE PAGA</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-text-primary">{buyerTotalKnown ? ars(quote.buyerTotal) : 'A consultar'}</p>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3"><dt>Precio base</dt><dd>{ars(quote.baseAmount)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Comisión IdentifiKte ({commission == null ? 'según plan' : `${commission}%`})</dt><dd>{commission == null ? 'A consultar' : ars(quote.platformFee)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Mercado Pago, estimado ({rateValid ? `${mpRate}%` : 'tarifa inválida'})</dt><dd>{buyerTotalKnown && rateValid ? ars(quote.mpCost) : 'A consultar'}</dd></div>
        <div className="flex justify-between gap-3"><dt>IVA estimado sobre Mercado Pago</dt><dd>{buyerTotalKnown && rateValid ? ars(quote.mpVat) : 'A consultar'}</dd></div>
      </dl>
      {!rateValid && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">Ingresá una tarifa estimada entre 0% y 100% para calcular los cargos.</p>}
      {quote.costsExceedBuyerTotal && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">Con estas condiciones los cargos estimados superan el pago. El neto no puede ser negativo; revisá el precio, la comisión del plan o la tarifa estimada.</p>}
      <div className="mt-4 grid gap-3 border-t border-brand-primary/20 pt-4 sm:grid-cols-3">
        <div><p className="text-xs text-text-secondary">NETO ESTIMADO POR ENTRADA</p><p className="text-2xl font-bold text-brand-primary">{netEstimateAvailable ? ars(quote.organizerNet) : commission == null ? 'Comisión pendiente' : 'Tarifa pendiente'}</p></div>
        <div><p className="text-xs text-text-secondary">PAGOS BRUTOS · {count.toLocaleString('es-AR')} ENTRADAS</p><p className="mt-1 text-lg font-bold text-text-primary">{buyerTotalKnown ? ars(quote.buyerTotal * count) : 'A consultar'}</p></div>
        <div><p className="text-xs text-text-secondary">NETO ESTIMADO · {count.toLocaleString('es-AR')} ENTRADAS</p><p className="mt-1 text-lg font-bold text-text-primary">{netEstimateAvailable ? ars(quote.organizerNet * count) : 'A consultar'}</p></div>
      </div>
    </div>
    <p className="text-xs leading-5 text-text-muted">Tarifas de referencia para pagos online publicadas por Mercado Pago Argentina (catálogo {tariffCatalog.version}, vigente desde {tariffCatalog.validFrom}). El costo real, impuestos jurisdiccionales, retenciones y fecha efectiva dependen de la cuenta y del medio elegido. El plazo elegido aquí solo simula: no cambia la configuración de Mercado Pago.</p>
  </section>;
}
