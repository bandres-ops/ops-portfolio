# Resumen estimado del evento

El resumen se actualiza al modificar precios, cantidades, cupo o escenario de cobro.
Con un único tipo activo sin cantidad explícita se usa el cupo total; esa cantidad
se normaliza también al guardar. Con varios tipos se requiere asignar sus cupos.
Las proyecciones usan sólo entradas activas disponibles (cantidad menos vendidas).

- **Transferencia con comprobante:** precio ingresado como total del comprador;
  comisión IdentifiKte del plan efectivo; neto luego de esa comisión. No se incluyen
  cargos, IVA ni controles de acreditación de Mercado Pago.
- **Pagos directos por Mercado Pago:** incluye modalidad de precio, comisión
  IdentifiKte y procesamiento/IVA estimados según el catálogo ya existente.
  Los cargos de MP son referencias, no una liquidación garantizada.

La selección se guarda en `settings.pricing_estimate_method` y se restaura en
creación, edición y configuración. Define el escenario de la proyección: no
habilita proveedores, no configura datos bancarios ni genera comisiones en el
ledger. Las transferencias llegan directamente a la organización; el descuento
del resumen expresa su neto económico estimado, no una retención automática.

La comisión se obtiene de `/api/organization/billing/pricing-context`. En edición
se utiliza `eventId` y su plan efectivo; los administradores globales seleccionan
el responsable mediante `adminId` al crear. Los permisos se verifican en el API.
Se respeta una comisión explícita de 0%; una comisión desconocida muestra error
visible y reintento en lugar de inventar un porcentaje. Las respuestas de una
organización anterior se descartan al cambiar de responsable.

Causas corregidas: ruta incorrecta `/api/billing/pricing-context` con error
silenciado; cantidad vacía interpretada como cero; cálculo de MP incondicional;
cantidad independiente del simulador que no coincidía con las entradas reales.
