# Operational Analytics UX v1

## Ubicación

La analítica operacional vive en `Evento → Reportes → Operación`. Es una vista histórica y explicable; no duplica el Command Center de `Evento → Operación en vivo`.

Cuando existe un Operational Summary `FINALIZED`, esta vista utiliza el snapshot actual versionado como fuente autoritativa. Mientras el evento está activo muestra métricas provisionales; durante la consolidación no presenta números finales ficticios.

## Estados de datos

- `UPCOMING`: el evento todavía no comenzó. La interfaz muestra preparación y no inventa ceros.
- `PROVISIONAL`: el evento está en curso. Los valores pueden cambiar y llevan la marca de datos provisionales.
- `FINAL`: la ventana operacional terminó según el contrato del backend. La interfaz presenta los valores como datos finales.
- Un error de API se presenta como error técnico separado de una advertencia de calidad parcial.

## Navegación y carga

La pestaña `Operación` mantiene el contexto de Reportes y contiene seis vistas: Resumen, Staff, Checkpoints, Rutas, Vehículos e Incidentes. El resumen solicita únicamente el endpoint agregado. Cada detalle se solicita al entrar a su pestaña, con paginación acotada y el `eventId` como parte de la ruta y de la clave de consulta. No se cargan trails, GPS crudo, listas completas ni datos de vehículos desde el resumen.

## Resumen

La primera fila presenta disponibilidad de staff, disponibilidad GPS, cumplimiento de checkpoints, finalización de rutas, cantidad de incidentes y tiempo promedio de resolución. Los valores vienen calculados por backend. `N/A` significa que no aplica o que no existe base suficiente; `0` significa una medición válida igual a cero. Cada indicador incluye contexto de numerador/denominador y una explicación accesible.

## Detalles

- Staff: disponibilidad y sesiones, sin rankings, teléfonos, emails, dispositivos ni coordenadas.
- Checkpoints: estados `Upcoming`, `Overdue`, `Reached` o `Not reached`, con fechas humanizadas.
- Rutas: finalización y progreso ponderado por checkpoints como métricas distintas.
- Vehículos: disponibilidad, episodios sin señal y detenciones, sin trazas ni evaluaciones de conductores.
- Incidentes: título seguro, severidad, estado y tiempos de resolución; los incidentes abiertos no tienen duración de resolución.

## Calidad, privacidad y permisos

Las advertencias de calidad se muestran como mensajes provenientes del backend. No se exponen GPS crudos, PII operativa, metadata de infraestructura ni payloads internos. La vista respeta `OPERATIONAL_ANALYTICS`, el aislamiento de organización/evento y los permisos existentes.

## Responsive

Los indicadores se adaptan a una grilla que colapsa en pantallas pequeñas. Las tablas usan scroll horizontal contenido y las herramientas no fuerzan un ancho mínimo de página. El diseño funciona en desktop, tablet y móvil sin convertir el informe en un dashboard de tarjetas anidadas.
