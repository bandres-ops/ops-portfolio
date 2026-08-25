# Semántica de métricas para la UX

Esta auditoría documenta los campos que ya existían y los campos de conteo
agregados para presentar la información sin cambiar los cálculos financieros.

| Métrica actual | Query/campo | Definición real | Problema de naming / tratamiento UX |
|---|---|---|---|
| Vendidas | `COUNT(*) FILTER (soldTicket)` | `payment_status=paid` y `buyer_total` (o `ticket_price`) mayor que cero. | No incluye cortesías ni entradas gratuitas manuales. Se presenta como `Pagadas con importe` o `Ventas monetarias`. |
| Emitidas | `COUNT(*) FILTER (paidRegistration)` | Registros con `payment_status=paid`; incluye ventas, manuales y cortesías de importe cero. Es la base de entradas con QR/check-in válido. | `Entradas emitidas` es más claro que `Vendidas`; no equivale a ventas monetarias. |
| Pagadas | `paidRegistration` / `tickets_paid` | Estado financiero exactamente `paid`; puede incluir importe cero. | Se usa en organización como `Entradas pagadas`, con aclaración de que incluye manuales y cortesías. |
| Pendientes | `payment_status='pending'` | Registros cuyo pago aún está pendiente, sin restringir por importe en la métrica de evento. | Se renombra a `Pendientes de pago`. |
| Fallidas | `payment_status='failed'` | Registros con intento de pago fallido. | Se mantiene en `Estado de cobros`, fuera de la primera línea. |
| Presentes | `checked_in=true` | Registros marcados por check-in; el scanner solo permite check-in de registros pagados. | Se mantiene como métrica operacional principal. |
| Pendientes de ingreso | `payment_status='paid' AND checked_in=false` | Entradas pagadas/emitidas que aún no hicieron check-in. | Se mantiene con label completo para diferenciarlo de pendientes de pago. |
| Capacidad | `events.settings->>'capacity'` | Cupo configurado del evento. | Se muestra como `emitidas / capacidad`; no se recalcula desde ventas. |
| Recaudación confirmada | `SUM(grossTicketValue)` filtrado por `paid` | Valor base de entradas pagadas, después de descuentos/add-ons y antes de la comisión de IdentifiKTe. | El label anterior `Recaudación actual` era ambiguo; no se presenta como neto. |
| Neto | Frontend: `totalIncome * (1 - feePercent/100)` | Derivación aproximada sobre `grossTicketValue`; no representa necesariamente un neto contable con todos los costos, refunds o processor fees. | Se elimina de la UI principal hasta contar con un neto formal auditado. |
| Ingreso proyectado | `capacity * settings.price` por evento | Proyección a ocupación completa con el precio base configurado. | Se presenta como `Proyección a capacidad`; no se mezcla con recaudación real. |
| Ingresos por adicionales | `getConsumedOptions()` + precios del schema | `income`: consumo registrado de opciones no inválidas; `projected`: límite de opción o consumo actual por precio. | Se presenta como `Adicionales proyectados`, mostrando aparte lo cobrado. |
| Ticket promedio | `AVG(buyerTotal)` en registros pagados con `ticket_price` | Promedio del total cobrado al comprador; puede incluir comisión de IdentifiKTe. | Se presenta como `Ticket promedio cobrado`, no como gasto neto. |
| Pendientes de cobro | `SUM(buyerTotal)` en `payment_status='pending'` | Monto que se espera cobrar de registros pendientes con total de comprador. | Se mantiene en PROYECCIÓN, no junto a recaudación confirmada. |

## Fuentes de entradas

El evento expone ahora un breakdown compacto de entradas emitidas pagadas usando
`registration_source`: `provider`, `manual` y `complimentary`. Esto evita asumir
que toda entrada es una venta de Mercado Pago. Las fuentes no reconocidas se
presentan como `Otro`; no se modifica el registro original ni su clasificación.

## Alcance financiero

No se modificaron ledger, pagos históricos, Mercado Pago, refunds, QR, check-in,
capacidad ni planes. El endpoint financiero conserva los cálculos existentes;
solo agrega `tickets_paid` y el endpoint de estadísticas de evento agrega
`paid_by_source` para presentación.
