# `PublicEventPage.jsx`: comportamiento preservado

El resumen visual de precios estaba renderizado en dos lugares: como campo `payment_total` dentro del formulario y como resumen final cuando el esquema no lo incluye.

El componente extraído conserva:

- subtotal, descuento, cargo de servicio y total calculados por `PublicEventPage`;
- moneda de la organización y formato monetario existente;
- instrucciones de pago manuales únicamente en el último paso;
- los mismos estilos y estados visuales para ambos contextos.

No se modifican cálculos, endpoints de registro o cupones, redirecciones de checkout, localStorage, QR, pagos, base de datos ni datos de organizaciones.
