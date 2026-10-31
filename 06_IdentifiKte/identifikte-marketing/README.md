# Identifikte — sitio comercial

Sitio estático Astro. Las consultas de demo usan la API de Identifikte; el resto del sitio no requiere servicios externos.

## Desarrollo

Requiere Node >=22.12.0.

- `npm ci`
- `npm run dev -- --background --host 127.0.0.1`
- `npm run build`
- `npm test` (verifica la salida de build)
- `npm run preview`
- `npm run social` (regenera la imagen social desde SVG y el logo oficial; sharp es dependencia de desarrollo)

La salida publicable está en `dist/`. Las rutas `/public/event/*` y los recursos `/assets/*` se sirven mediante Pages Functions desde el frontend de eventos, manteniendo `identifikte.app` en la URL pública. El resto del sitio continúa servido por Astro.

## Contenido y marca

- Home: `src/pages/index.astro`.
- FAQ, comparación, navegación y enlaces externos: `src/data/site.ts`.
- Estilos: `src/styles/global.css`.
- Marca original: `public/identifikte-*.svg`.
- Tipografía Manrope autoalojada: `public/fonts/`, licencia OFL incluida.
- Fuente comercial canónica: `../docs/FINAL_COMMERCIAL_PLAN_MATRIX.md`. No inventar mensualidad Pro ni límites Enterprise.
- Los visuales de QR y recorrido son diagramas demostrativos, no capturas del producto.

## Contacto

El formulario propio envía `POST /api/public/marketing/demo-requests` a la API, sin cookies. La API guarda cada consulta de forma idempotente y luego intenta notificar al destinatario configurado con `MARKETING_LEAD_RECIPIENT` (por defecto `EMAIL_REPLY_TO` o `soporte@identifikte.app`). Los envíos de correo fallidos permanecen en la tabla `marketing_demo_requests` con `notification_status='failed'` para revisión operativa. No se envían campos personales a analytics.

En el dominio público se usa `https://api.identifikte.app`. Para un entorno local o de prueba, configurar `PUBLIC_MARKETING_API_URL` con la URL de una API **no productiva**; sin esa variable el formulario local no envía datos. La API permite `https://identifikte.app` y `https://www.identifikte.app` y, en desarrollo, el puerto 4321 de Astro.

Orden de publicación: (1) revisar y aplicar la migración `0130_marketing_demo_requests` en el entorno elegido, (2) desplegar la API y confirmar la configuración del correo, (3) desplegar este sitio, (4) hacer una solicitud autorizada de extremo a extremo y comprobar almacenamiento, aviso y página `/gracias`. No se debe publicar la landing antes de que el endpoint esté disponible.

## Analytics y SEO

Opcional: definir `PUBLIC_GA_MEASUREMENT_ID=G-...` en el entorno de build. Sin ID válido no se carga Google Analytics. Con un ID válido, el script se carga únicamente tras aceptar analítica en el aviso de cookies. El enlace «Configurar cookies» permite cambiar la preferencia guardada en el navegador.

Eventos: `demo_cta`, `mobile_demo_cta`, `view_plans`, `form_open`, `form_submit`, `generate_lead`. Visitar directamente `/gracias` no marca una conversión: requiere el indicador de envío en la sesión. Si el navegador bloquea sessionStorage, la confirmación funciona sin esa medición.

Canonical y sitemap apuntan a `https://www.identifikte.app`. Gracias y 404 son noindex. Organization, SoftwareApplication, Service y FAQPage usan contenido verificable; no hay ratings ni clientes inventados.

## Antes de publicar

1. Incorporar la identificación legal y el domicilio del titular del servicio en privacidad y términos cuando estén disponibles. Hoy se informa de forma explícita que esos datos aún no están publicados; esto no reemplaza una revisión legal antes de lanzar campañas de adquisición.
2. Completar la secuencia de publicación del formulario y verificar la recepción con una consulta autorizada.
3. Revisar las consultas con `notification_status='failed'`; la persistencia protege el dato, pero el aviso por correo no tiene reintento automático.
4. Si se habilita GA, verificar eventos en la propiedad real y configuración de consentimiento aplicable.
5. Revisar desktop/mobile, estado HTTP 404 y redirecciones en hosting.

Detalle de alcance, pruebas y limitaciones: `WEBSITE_REBUILD.md`.
