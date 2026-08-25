# `SaaSSuperAdminPage.jsx`: comportamiento preservado

Se extrajeron a `utils/saasSuperAdminSelectors.js` las funciones puras de presentación y selección:

- formato de moneda, planes y límites;
- filtrado de organizaciones por búsqueda, plan y estado;
- ordenamiento de planes y organizaciones.

Se mantienen intactos los endpoints y payloads de creación de planes, creación/edición de organizaciones, suspensión y eliminación.

No se modifican datos existentes, DB, QR, pagos, UX ni contratos de API. El ordenamiento ahora trabaja sobre copias de las colecciones, evitando mutar accidentalmente el estado recibido.
