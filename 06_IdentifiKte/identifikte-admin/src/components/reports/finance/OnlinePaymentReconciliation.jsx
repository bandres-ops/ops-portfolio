import { useState } from 'react';
import { useEffect } from 'react';
import api from '../../../services/api';
import { formatMoney } from '../../../utils/financialReportFormatting.js';
import { formatCount } from '../../../utils/financialReportFormatting.js';
export default function OnlinePaymentReconciliation({ eventId }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    let current = true;
    api
      .get('/api/organization/billing/financial-summary', { params: eventId ? { eventId } : {} })
      .then((response) => {
        if (current) {
          setData(response.data?.data || null);
          setState('ready');
        }
      })
      .catch(() => {
        if (current) setState('error');
      });
    return () => {
      current = false;
    };
  }, [eventId]);
  const currencies = data?.currencies || [];
  return (
    <section
      className="border-y border-border-subtle py-4"
      aria-labelledby="online-finance-reconciliation-title"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="online-finance-reconciliation-title" className="text-sm font-bold text-text-primary">
          Conciliación de pagos online
        </h2>
        <span className="text-xs text-text-muted">Fuente: registros conciliados con Mercado Pago</span>
      </div>
      <p className="mt-1 max-w-3xl text-xs leading-5 text-text-muted">
        Este desglose corresponde solo a Checkout Pro. Transferencias, cobros manuales, cortesías y
        suscripciones se mantienen en sus secciones y no se suman aquí. No representa el saldo disponible en
        la cuenta del vendedor.
      </p>
      {state === 'loading' ? (
        <p role="status" className="mt-3 text-sm text-text-muted">
          Cargando conciliación online…
        </p>
      ) : state === 'error' ? (
        <p role="alert" className="mt-3 text-sm text-text-secondary">
          No se pudo cargar la conciliación de Mercado Pago. Los totales generales del informe conservan su
          fuente original.
        </p>
      ) : currencies.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">No hay pagos online registrados para este alcance.</p>
      ) : (
        <div className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">
          {currencies.map((item) => (
            <div key={item.currency} className="py-3 first:pt-2 last:pb-2">
              <p className="mb-2 text-xs font-semibold text-text-secondary">Importes en {item.currency}</p>
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Ventas brutas online aprobadas', formatMoney(item.grossConfirmed, item.currency)],
                  [
                    'Comisión solicitada a IdentifiKte',
                    formatMoney(item.platformFeeRequested, item.currency),
                  ],
                  ['Comisión confirmada por MP', formatMoney(item.platformFeeConfirmed, item.currency)],
                  [
                    'Cargo de procesamiento informado',
                    formatMoney(item.processorFeeConfirmed, item.currency),
                  ],
                  ['Neto confirmado por MP', formatMoney(item.netReceivedConfirmed, item.currency)],
                  ['Neto estimado', formatMoney(item.estimatedOrganizationNet, item.currency)],
                  ['Pagos pendientes', formatCount(item.pendingCount)],
                  [
                    'Reembolsos confirmados',
                    formatMoney(
                      data.refundsByCurrency?.find((refund) => refund.currency === item.currency)
                        ?.confirmedAmount,
                      item.currency
                    ),
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-text-muted">{label}</dt>
                    <dd className="mt-1 text-sm font-semibold text-text-primary">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[11px] text-text-muted">
                {item.netReceivedConfirmedCount || 0} pagos con neto confirmado ·{' '}
                {item.approvedCount - (item.netReceivedConfirmedCount || 0)} sin conciliación completa.
                Mercado Pago administra la disponibilidad; la fecha informada no confirma que el dinero ya
                esté disponible.
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
