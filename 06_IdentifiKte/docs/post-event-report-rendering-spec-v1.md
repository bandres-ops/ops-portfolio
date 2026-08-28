# Post-Event Report Rendering Specification v1

El renderer recibe únicamente un snapshot post-evento ya validado. Produce HTML imprimible y descargable con el mismo modelo, sin consultar tablas de registraciones, pagos, check-in u operación.

## Documento

El HTML incluye portada, resumen ejecutivo, registraciones, asistencia, pico de check-in, finanzas, resumen operacional, calidad de datos y footer. Las secciones usan las etiquetas semánticas del contrato: ventas netas de entradas no se presenta como margen de plataforma; la calidad parcial se muestra explícitamente.

El contenido controlado por organizadores se escapa antes de insertarse en HTML. Los nombres, moneda, zona horaria y branding se toman del snapshot. El resolver canónico mantiene la prioridad evento → organización → IdentifiKTe.

## Acceso y limitaciones V1

Preview y descarga requieren autenticación, rol owner/admin, permiso de estadísticas, entitlement `ADVANCED_ANALYTICS`, organización y evento coincidentes. No hay URL pública, envío por email ni exposición en `/api/v1`.

El repositorio no contiene un renderer server-side PDF seguro ni una dependencia aprobada para navegador headless. Por eso V1 entrega HTML imprimible: no se presenta un PDF ficticio ni se agrega una dependencia pesada solo para cumplir el formato. La futura generación PDF debe derivar del mismo HTML/snapshot y no crear un nuevo snapshot.
