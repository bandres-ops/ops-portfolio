# `OperationalMapPage.jsx`: comportamiento preservado

Se extrajeron a `utils/mapUtils.js` las proyecciones puras de ubicaciones visibles, última actualización y cálculo de distancia a checkpoints.

Se mantienen sin cambios:

- endpoints de ubicaciones y checkpoints;
- conexión Socket.IO y actualizaciones en tiempo real;
- guardado y eliminación de checkpoints;
- mapa Leaflet, rutas históricas, marcadores y popups;
- criterios de online/offline, ordenamiento, radio y presencia dentro del checkpoint.

No se modifican datos de organizaciones, base de datos, QR, pagos ni contratos de API.
