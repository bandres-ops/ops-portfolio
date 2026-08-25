# Semántica de métricas de IdentifiKTe

La base actual no tiene entidades `orders` ni `tickets` separadas.

- **Registration**: una fila de `registrations`/`registrations_base`; representa la inscripción de una persona a un evento.
- **Attendee**: una fila de `attendees`; representa la cuenta/persona reutilizable. No es sinónimo de registration.
- **Ticket**: no existe como tabla independiente. En el modelo actual, una registration confirmada representa un ticket para ese evento.
- **Sold ticket**: registration con `payment_status = 'paid'` y `buyer_total` (con fallback histórico a `ticket_price`) mayor que cero.
- **Paid registration**: registration con `payment_status = 'paid'`, incluso si el importe es cero.
- **Order**: no implementado; no se infiere ni se crea desde una registration.
- **Buyer**: no existe como entidad separada. En el modelo actual se identifica por los datos de comprador de la registration (`email`, `full_name`); no se deduplican compradores entre registrations.
- **Check-in**: `checked_in = true` en la registration. La tabla `scans` registra intentos/acciones de scanner y no debe contarse como personas únicas.
- **Gross ticket value**: `base_amount` de registrations pagadas, con fallback histórico a `ticket_price`.
- **Buyer total**: `buyer_total`, con fallback histórico a `ticket_price`; es el importe cobrado al comprador.
- **IdentifiKTe revenue**: `identifikte_fee_amount` de registrations pagadas; usa fallbacks históricos explícitos cuando ese snapshot no existe. No equivale al gross ticket value ni al buyer total.

Ejemplos:

| Registro | Estado | Buyer total | Base | Resultado |
|---|---|---:|---:|---|
| A | paid | 108 | 100 | 1 ticket vendido, gross 100, buyer total 108 |
| B | paid | 0 | 0 | registration pagada, 0 tickets vendidos |
| C | pending | 108 | 100 | 0 tickets vendidos, 0 revenue reconocido |
| D | refunded | 108 | 100 | no es venta vigente ni revenue reconocido |

Las consultas backend deben reutilizar `src/services/metricsDefinitions.js`.
