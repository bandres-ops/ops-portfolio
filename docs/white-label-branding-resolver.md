# White Label Enterprise — Branding Resolver (Parte 2)

El branding efectivo se resuelve en `src/services/brandingResolver.js` con una única precedencia: evento, organización y finalmente IdentifiKTe. La combinación se realiza sobre inputs antes de calcular tokens derivados con `resolveBrandTheme`; nunca se mezclan temas ya resueltos.

El resultado incluye `source`, logo, imagen visual, nombres de contexto y el tema normalizado. Los assets siguen fallback por campo: logo del evento, logo de organización y logo default. El nombre siempre pertenece al evento; la organización no reemplaza el nombre del evento.

La capacidad White Label controla los campos avanzados durante la resolución. Un downgrade no borra configuración: simplemente deja de aplicar temporalmente los overrides avanzados. El branding básico existente continúa funcionando. Los consumidores públicos reciben el resultado seguro y los paneles administrativos no cambian su tema.
