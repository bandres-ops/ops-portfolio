import { useMemo, useState } from 'react';
import { Calculator, Clock3, Info } from 'lucide-react';
import { COLLECTION_METHODS } from '../../utils/eventPricingEstimate';
import { CHECKOUT_PRO_TARIFF_CATALOG } from '../../config/checkoutProTariffCatalog';
import { currencyFractionDigits, estimateTicketPrice, PRICE_MODES, priceForTargetNet } from '../../utils/ticketPricing';

const money = (value, currency) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency || 'ARS' }).format(Number(value || 0));

export default function TicketPriceSimulator({ price, onPriceChange, pricingMode, onPricingModeChange, feePercent, collectionMethod = COLLECTION_METHODS.MERCADO_PAGO, quantity: configuredQuantity, currency = 'ARS', tariffCatalog: configuredCatalog, payoutPeriod = '10-days', onPayoutPeriodChange, estimatedRate, onEstimatedRateChange, onUseCalculatedPrice }) {
  const direct = collectionMethod === COLLECTION_METHODS.MERCADO_PAGO;
  const effectiveMode = direct ? pricingMode : PRICE_MODES.FINAL;
  const tariffCatalog = configuredCatalog?.options?.length ? configuredCatalog : CHECKOUT_PRO_TARIFF_CATALOG;
  const [localPeriodId, setPeriodId] = useState('10-days');
  const [localCustomRate, setCustomRate] = useState('');
  const periodId = onPayoutPeriodChange ? payoutPeriod : localPeriodId;
  const customRate = onEstimatedRateChange ? (estimatedRate ?? '') : localCustomRate;
  const [localQuantity, setQuantity] = useState('100');
  const quantity = configuredQuantity ?? localQuantity;
  const [targetNet, setTargetNet] = useState('');
  const [addonAmount, setAddonAmount] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const period = tariffCatalog.options.find((option) => option.id === periodId) || tariffCatalog.options[0];
  const mpRate = direct ? (customRate === '' ? period.ratePercent : Number(customRate)) : 0;
  const rawCommission = feePercent == null ? null : Number(feePercent);
  const commission = rawCommission !== null && Number.isFinite(rawCommission) && rawCommission >= 0 && rawCommission <= 100 ? rawCommission : null;
  const buyerTotalKnown = commission !== null || effectiveMode === PRICE_MODES.FINAL;
  const rateValid = Number.isFinite(mpRate) && mpRate >= 0 && mpRate <= 100;
  const vatPercent = direct ? tariffCatalog.vatPercent : 0;
  const pricingResult = useMemo(() => {
    try {
      return { quote: estimateTicketPrice({
        baseAmount: price, addonAmount, discountAmount, currency,
        feePercent: commission ?? 0,
        pricingMode: effectiveMode,
        mpRatePercent: rateValid ? mpRate : 0,
        vatPercent,
      }), error: null };
    } catch (error) {
      return { quote: null, error: error.message };
    }
  }, [price, addonAmount, discountAmount, currency, commission, effectiveMode, mpRate, rateValid, vatPercent]);
  const quote = pricingResult.quote;
  const netEstimateAvailable = Boolean(quote && commission !== null && rateValid && quote.vatKnown);
  const count = Math.max(0, Math.min(500000, Math.trunc(Number(quantity) || 0)));
  let targetPrice = null;
  if (targetNet && netEstimateAvailable) {
    try {
      targetPrice = priceForTargetNet({
        targetNet, addonAmount, discountAmount, currency, feePercent: commission, pricingMode: effectiveMode, mpRatePercent: mpRate,
        vatPercent,
      });
    } catch { targetPrice = null; }
  }

  return <section className="space-y-5 rounded-xl border border-border bg-background/45 p-4 sm:p-5" aria-label="Simulador de precio de entrada">
    <div>
      <h3 className="flex items-center gap-2 font-bold text-text-primary"><Calculator size={18} className="text-brand-primary"/> Precio y acreditación</h3>
      <p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">Definí cuánto paga el participante y estimá cuánto recibe tu organización. {direct ? 'Los cargos de Mercado Pago pueden variar según tu cuenta, el medio de pago y la jurisdicción.' : 'Para transferencias se descuenta únicamente la comisión estimada de IdentifiKte de tu plan.'}</p>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>{effectiveMode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? 'Precio base por entrada' : 'Precio final por entrada'}</span>
        <span className="flex h-11 items-center gap-2 rounded-[10px] border border-border bg-input-background px-3 text-text-muted"><span aria-hidden="true">{currency}</span><input aria-label={`Precio de entrada en ${currency}`} type="number" min="0" max="100000000" step={currencyFractionDigits(currency) === 0 ? '1' : '0.01'} value={price} onChange={(event) => onPriceChange(event.target.value)} className="w-full bg-transparent text-text-primary outline-none" /></span>
      </label>
      {direct && <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>Cómo querés mostrar el precio</span>
        <select aria-label="Modalidad de precio" value={pricingMode} onChange={(event) => onPricingModeChange(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary focus:border-brand-primary focus:outline-none">
          <option value={PRICE_MODES.FINAL}>Precio final, comisión incluida</option>
          <option value={PRICE_MODES.BASE_PLUS_PLATFORM_FEE}>Precio base + comisión IdentifiKte</option>
        </select>
      </label>}
    </div>
    <p className="-mt-3 flex gap-2 text-xs leading-5 text-text-muted"><Info size={15} className="mt-0.5 shrink-0"/>{!direct ? 'El participante transfiere el precio ingresado. El neto de esta estimación descuenta la comisión de IdentifiKte.' : pricingMode === PRICE_MODES.FINAL
      ? 'El total del checkout coincide con el precio ingresado. La comisión de IdentifiKte y Mercado Pago se descuentan de lo que recibe la organización.'
      : 'El checkout suma la comisión contractual de IdentifiKte al precio base. Mercado Pago y la organización reciben su parte según el split del marketplace.'}</p>

    {direct && <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary">
        <span>Disponibilidad estimada del dinero</span>
        <span className="flex items-center gap-2"><Clock3 size={15} className="text-brand-primary"/><select aria-label="Plazo de acreditación estimado" value={periodId} onChange={(event) => { (onPayoutPeriodChange || setPeriodId)(event.target.value); (onEstimatedRateChange || setCustomRate)(''); }} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary">
          {tariffCatalog.options.map((option) => <option key={option.id} value={option.id}>{option.label} · {option.ratePercent}% + IVA de referencia</option>)}
        </select></span>
      </label>
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Comisión estimada de Mercado Pago</span>
        <span className="flex h-11 items-center rounded-[10px] border border-border bg-input-background px-3"><input aria-label="Porcentaje estimado de Mercado Pago" type="number" min="0" max="100" step="0.01" value={customRate} placeholder={`${period.ratePercent}%`} onChange={(event) => (onEstimatedRateChange || setCustomRate)(event.target.value)} className="w-full bg-transparent text-text-primary outline-none"/><span className="text-text-muted">%</span></span>
      </label>
    </div>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Adicionales por compra · solo simulación</span><input aria-label={`Adicionales por compra en ${currency}`} type="number" min="0" max="100000000" step={currencyFractionDigits(currency) === 0 ? '1' : '0.01'} value={addonAmount} onChange={(event) => setAddonAmount(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary" /></label>
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Descuento aplicado · solo simulación</span><input aria-label={`Descuento aplicado en ${currency}`} type="number" min="0" max="100000000" step={currencyFractionDigits(currency) === 0 ? '1' : '0.01'} value={discountAmount} onChange={(event) => setDiscountAmount(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary" /></label>
    </div>
    {direct && <p className="-mt-2 text-xs text-text-muted">Medio de cobro estimado: Checkout Pro con marketplace OAuth. Quien compra elige el medio de pago; Mercado Pago define el costo efectivo de esa operación.</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {configuredQuantity == null ? <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>Entradas estimadas</span><input aria-label="Cantidad estimada de entradas" type="number" min="0" max="500000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary"/></label> : <p className="text-sm text-text-secondary">Entradas disponibles de este tipo: <strong>{count.toLocaleString('es-AR')}</strong></p>}
      <label className="space-y-1.5 text-sm font-medium text-text-secondary"><span>¿Cuánto querés recibir neto por entrada?</span><input aria-label="Objetivo neto por entrada" type="number" min="0" max="100000000" step="0.01" value={targetNet} onChange={(event) => setTargetNet(event.target.value)} placeholder="Opcional" className="h-11 w-full rounded-[10px] border border-border bg-input-background px-3 text-text-primary"/></label>
    </div>
    {targetNet && <div className="rounded-lg border border-border bg-surface/70 p-3 text-sm text-text-secondary">{!netEstimateAvailable ? (direct ? 'La calculadora inversa necesita la comisión del plan y una tarifa estimada válida.' : 'La calculadora inversa necesita la comisión del plan.') : targetPrice == null ? 'No se pudo calcular un precio dentro del límite permitido.' : <><p>Precio base estimado para recibir al menos {money(targetNet, currency)} netos: <strong className="text-text-primary">{money(targetPrice, currency)}</strong></p>{onUseCalculatedPrice && <button type="button" onClick={() => onUseCalculatedPrice(targetPrice)} className="mt-2 min-h-9 rounded-lg border border-brand-primary/40 px-3 text-xs font-bold text-brand-primary hover:bg-brand-primary/10">Usar este precio</button>}</>} <span className="block text-xs">{direct ? 'Estimación basada en las tarifas seleccionadas; no garantiza la liquidación final.' : 'Estimación del neto después de la comisión de tu plan.'}</span></div>}

    <div className="rounded-xl border border-brand-primary/30 bg-brand-primary/[0.07] p-4 sm:p-5">
      <p className="text-xs font-semibold text-text-secondary">EL PARTICIPANTE PAGA</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight text-text-primary">{buyerTotalKnown && quote ? money(quote.buyerTotal, currency) : 'A consultar'}</p>
      {pricingResult.error && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{pricingResult.error} Ajustá los importes a la precisión admitida para {currency}.</p>}
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3"><dt>Entrada</dt><dd>{quote ? money(quote.baseAmount, currency) : 'A consultar'}</dd></div>
        <div className="flex justify-between gap-3"><dt>Adicionales</dt><dd>{quote ? money(quote.addonAmount, currency) : 'A consultar'}</dd></div>
        <div className="flex justify-between gap-3"><dt>Descuento</dt><dd>{quote ? `−${money(quote.discountAmount, currency)}` : 'A consultar'}</dd></div>
        <div className="flex justify-between gap-3"><dt>Comisión IdentifiKte ({commission == null ? 'según plan' : `${commission}%`})</dt><dd>{commission == null || !quote ? 'A consultar' : money(quote.platformFee, currency)}</dd></div>
        {direct && <>
        <div className="flex justify-between gap-3"><dt>Mercado Pago, estimado ({rateValid ? `${mpRate}%` : 'tarifa inválida'})</dt><dd>{buyerTotalKnown && rateValid && quote ? money(quote.mpCost, currency) : 'A consultar'}</dd></div>
        <div className="flex justify-between gap-3"><dt>IVA estimado sobre Mercado Pago</dt><dd>{buyerTotalKnown && rateValid && quote?.vatKnown ? money(quote.mpVat, currency) : 'A consultar'}</dd></div>
        </>}
      </dl>
      {!rateValid && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">Ingresá una tarifa estimada entre 0% y 100% para calcular los cargos.</p>}
      {quote?.costsExceedBuyerTotal && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">Con estas condiciones los cargos estimados superan el pago. El neto no puede ser negativo; revisá el precio, la comisión del plan o la tarifa estimada.</p>}
      <div className="mt-4 grid gap-3 border-t border-brand-primary/20 pt-4 sm:grid-cols-3">
        <div><p className="text-xs text-text-secondary">NETO ESTIMADO POR ENTRADA</p><p className="text-2xl font-bold text-brand-primary">{netEstimateAvailable ? money(quote.organizerNet, currency) : pricingResult.error ? 'Ajustá la precisión' : commission == null ? 'Comisión pendiente' : 'Tarifa pendiente'}</p></div>
        <div><p className="text-xs text-text-secondary">PAGOS BRUTOS · {count.toLocaleString('es-AR')} ENTRADAS</p><p className="mt-1 text-lg font-bold text-text-primary">{buyerTotalKnown && quote ? money(quote.buyerTotal * count, currency) : 'A consultar'}</p></div>
        <div><p className="text-xs text-text-secondary">NETO ESTIMADO · {count.toLocaleString('es-AR')} ENTRADAS</p><p className="mt-1 text-lg font-bold text-text-primary">{netEstimateAvailable ? money(quote.organizerNet * count, currency) : 'A consultar'}</p></div>
      </div>
    </div>
    {direct && <p className="text-xs leading-5 text-text-muted">Tarifa ilustrativa de {tariffCatalog.sourceName} · catálogo {tariffCatalog.version} ({tariffCatalog.validFrom}). No es una cotización personalizada. Mercado Pago administra la disponibilidad según las condiciones de tu cuenta; IdentifiKte no custodia ni libera esos fondos. Adicionales y descuentos de arriba son solo escenarios y no modifican entradas ni cobros.</p>}
  </section>;
}
