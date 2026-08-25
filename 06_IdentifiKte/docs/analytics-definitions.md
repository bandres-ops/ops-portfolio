# Definiciones de analytics

El esquema actual no tiene entidades `orders`, `tickets` o `attendees` separadas. Una fila de `registrations` es la unidad histórica de participación y ticket; los agregados deben conservar esa realidad.

| Métrica | Definición |
|---|---|
| registration | Inscripción de una persona a un evento. |
| ticket | Unidad vendible representada actualmente por una registration. |
| sold | registration con estado `paid` y total del comprador mayor que cero. |
| paid | registration con `payment_status = paid`; puede ser cortesía de importe cero. |
| attendee | Persona asociada a una registration. |
| check-in | registration marcada `checked_in = true`, con evidencia de scanner cuando corresponde. |
| buyer total | Total cobrado al comprador, incluida la comisión de IdentifiKTe cuando existe. |
| gross ticket value | Valor base de la entrada después de descuentos/add-ons y antes de la comisión de plataforma. |
| IdentifiKTe revenue | Comisión de plataforma registrada o derivada de `buyer_total - base_amount`; no incluye processor fees no informadas por Mercado Pago. |

## Disponibilidad por plan

Standard conserva el endpoint agregado del evento: vendidos, ingresos brutos, registrations/asistentes, check-ins, pendientes, capacidad, tipo de ticket, cupones, estados de pago y actividad básica del scanner.

Pro expone `/api/events/:eventId/advanced-analytics` únicamente con datos persistidos: ventas por hora, throughput de entradas, rendimiento de scanners, tiempos de check-in y comparación con eventos de la misma organización. Checkpoints, grupos y analítica GPS permanecen explícitamente no disponibles hasta que existan datos agregables para ellos.

Todas las consultas de dashboard son agregadas; no se consulta una fila individual por registro desde el dashboard.
