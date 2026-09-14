# Identifikte — sitio comercial

Sitio estático Astro. Este paquete no modifica la API, el admin ni la aplicación de asistentes.

## Desarrollo

Requiere Node >=22.12.0.

- `npm ci`
- `npm run dev -- --background --host 127.0.0.1`
- `npm run build`
- `npm test` (verifica la salida de build y validación de mensajes de Tally)
- `npm run preview`
- `npm run social` (regenera la imagen social desde SVG y el logo oficial; sharp es dependencia de desarrollo)

La salida publicable está en `dist/`. El servidor de hosting debe servir `404.html` con estado HTTP 404 para rutas desconocidas. Se conserva la redirección existente `/public/event/*`.

## Contenido y marca

- Home: `src/pages/index.astro`.
- FAQ, comparación, navegación y enlaces externos: `src/data/site.ts`.
- Estilos: `src/styles/global.css`.
- Marca original: `public/identifikte-*.svg`.
- Tipografía Manrope autoalojada: `public/fonts/`, licencia OFL incluida.
- Fuente comercial canónica: `../docs/FINAL_COMMERCIAL_PLAN_MATRIX.md`. No inventar mensualidad Pro ni límites Enterprise.
- Los visuales de QR y recorrido son diagramas demostrativos, no capturas del producto.

## Contacto

Se conserva Tally `EkV9lo`. Su script oficial ajusta la altura del embed. El componente muestra un enlace externo y un aviso si no recibe confirmación de carga en 15 segundos; una carga tardía recupera el formulario.

Solo se acepta `Tally.FormSubmitted` del origen Tally, de la ventana del iframe y del formulario esperado, con identificador de envío. Redirige a `/gracias`. Las respuestas personales no se envían a analytics.

Pendiente de validación real: envío autorizado y recepción de la consulta; la vista incrustada no cargó en el navegador de prueba, aunque el formulario directo sí. El formulario externo tiene un campo WhatsApp adicional a los seis pedidos. Cambiar los campos o el destino de confirmación del formulario externo requiere acceso a su configuración en Tally.

## Analytics y SEO

Opcional: definir `PUBLIC_GA_MEASUREMENT_ID=G-...` en el entorno de build. Sin ID válido no se carga Google Analytics.

Eventos: `demo_cta`, `mobile_demo_cta`, `view_plans`, `form_open`, `form_submit`, `generate_lead`. Visitar directamente `/gracias` no marca una conversión: requiere el indicador de envío en la sesión. Si el navegador bloquea sessionStorage, la confirmación funciona sin esa medición.

Canonical y sitemap apuntan a `https://www.identifikte.app`. Gracias y 404 son noindex. Organization, SoftwareApplication, Service y FAQPage usan contenido verificable; no hay ratings ni clientes inventados.

## Antes de publicar

1. Completar los campos `[COMPLETAR POR IDENTIFIKTE]` conservados en privacidad y términos.
2. Verificar la carga y envío de Tally desde el dominio de destino; comprobar recepción y `/gracias`.
3. Confirmar el campo WhatsApp adicional y la configuración del formulario externo.
4. Si se habilita GA, verificar eventos en la propiedad real y configuración de consentimiento aplicable.
5. Revisar desktop/mobile, estado HTTP 404 y redirecciones en hosting.

Detalle de alcance, pruebas y limitaciones: `WEBSITE_REBUILD.md`.
