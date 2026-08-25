# `EventDashboardPage.jsx`: comportamiento preservado

La lógica pura de filtros de adicionales, filtrado de inscripciones, tasa de pago y etiquetas de estado se extrajo a `utils/eventDashboardFilters.js`.

Se mantienen sin cambios:

- endpoints de carga, exportación, importación, pagos manuales, rechazo y reenvío de QR;
- paginación, polling, permisos y virtualización de la tabla;
- criterios de adicionales con precio/límite y valores booleanos aceptados;
- etiquetas visibles y cálculo de la tasa de pago.

El refactor no ejecuta escrituras de datos, no modifica la base de datos, no toca organizaciones existentes ni altera QR o pagos.
