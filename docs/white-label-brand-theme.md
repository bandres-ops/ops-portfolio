# White Label Enterprise — Brand Theme (Parte 1)

La identidad visual configurable conserva los campos básicos existentes y agrega un tema de marca canónico para eventos: `primary`, `secondary` y `accent`. Los valores se guardan como input validado en la configuración del evento; no se persisten tonos derivados.

El resolver puro `src/utils/brandTheme.js` normaliza hexadecimales (`#RGB` a `#RRGGBB`), calcula luminancia y contraste WCAG, deriva foregrounds legibles, superficies, bordes, estados hover/focus y tokens semánticos controlados por el sistema. Los colores de éxito, advertencia, peligro e información no quedan bajo control arbitrario del cliente.

La configuración de Identidad Visual incluye un preview basado en los colores seleccionados. El backend valida nuevamente los campos y rechaza CSS arbitrario, claves desconocidas y combinaciones inseguras. La API de branding de organización devuelve `resolved_branding` para consumidores futuros sin exponer datos sensibles.

Los valores legacy de branding siguen siendo compatibles. La configuración existente no se elimina y el panel administrativo mantiene su tema IdentifiKTe; la personalización se reserva para la experiencia pública y su preview. La edición avanzada continúa protegida por el entitlement de branding existente y por el RBAC vigente.
