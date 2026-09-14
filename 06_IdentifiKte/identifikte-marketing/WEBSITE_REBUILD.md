# IDENTIFIKTE — WEBSITE REBUILD

STATUS: PARTIAL

Implementación del sitio comercial completada y build validado. No publicado. El estado global sigue PARTIAL por la configuración legal incompleta y la validación externa del formulario pendiente. No se modificaron API, admin, attendee, pagos ni entitlements.

## CONCEPT

Una operación conectada, del registro al cierre. Dirección editorial oscura, Manrope autoalojada, logos oficiales y verde de marca; las secciones claras de acreditación/contacto separan momentos de la lectura. Se construyeron HTML, CSS y SVG nuevos. Sin fotos, dashboards ficticios, métricas inventadas, glows, librerías de animación ni tarjetas anidadas.

Los visuales son diagramas conceptuales explícitamente rotulados. El hero permite simular una validación; no presenta una entrada ficticia como acceso real ni como captura del producto.

## FINAL ARCHITECTURE

Header → Hero → Posicionamiento y problema → Antes/Durante/Después → QR, scanner y check-in → Operación, staff e incidencias → Por qué Identifikte → Tipos de eventos → Planes y comparación → FAQ → Contacto → Footer.

Se agruparon funciones relacionadas para evitar repetir todo el catálogo o producir decenas de secciones.

## HERO

H1: “Gestioná eventos, accesos y operación desde un mismo lugar.”

SUBHEAD: “Registrá asistentes, gestioná entradas y QR, acreditá accesos y coordiná a tu equipo durante el evento, con información para revisar lo que pasó.”

CTA: “Solicitar una demo”. Secundario: “Ver cómo funciona”.

Microcopy: “Contanos qué tipo de evento organizás. Te respondemos dentro de 1 día hábil.”

Visual: ejemplo de acceso digital con registro, QR, validación y check-in. Acción reversible con estado anunciado a tecnologías de asistencia.

## WHY IDENTIFIKTE

Composición editorial, no seis tarjetas: información vinculada al evento; utilidad después de la venta; posibilidad de revisar lo ocurrido; modalidades según la operación. Los roles y la coordinación en campo se desarrollan junto a operación.

## BEFORE / DURING / AFTER

- Antes: evento, formularios, registros, entradas, pagos, accesos, staff y permisos.
- Durante: QR/scanner/check-in; coordinación, incidencias y mapa en planes avanzados.
- Después: asistencia, ventas, actividad e historial; analytics/reportes/exportaciones avanzados desde Pro.

## FEATURES

Cuatro grupos: organizar; vender y acreditar; coordinar; analizar y conectar. Se explican registros, accesos, scanner, staff, permisos, incidencias con prioridad/responsable/evidencia/historial, Live Operations, GPS, checkpoints, rutas, analytics, exportaciones, automatizaciones, branding, integraciones y white label con sus límites comerciales.

Incidencias: Creado → Asignado → En atención → Resuelto. Sin SLA inventado.

## PLANS

Fuente: `../docs/FINAL_COMMERCIAL_PLAN_MATRIX.md`, complementada con la mensualidad Standard explícita en el pedido.

STANDARD: $0/mes, 8%, hasta 1.000 asistentes/evento y 5 staff. Eventos pagos, formularios básicos, entradas, QR/scanner/check-in, métricas esenciales. Sin eventos gratuitos ni Live Operations.

PRO: mensualidad “Consultar”, 5%, hasta 10.000 asistentes/evento y 20 staff. Eventos gratuitos, formularios avanzados/uploads, Live Operations, GPS/checkpoints/rutas/incidencias, analytics/exportaciones/automatizaciones y branding avanzado.

ENTERPRISE: a medida, límites acordados y comisión negociable. Capacidades Pro más Vehicle Tracking, automatizaciones avanzadas, white label, dominio, API keys, integraciones, webhooks, remitente propio y soporte según acuerdo. No se promete ilimitado.

Comparación desplegable de diferencias importantes; en móvil tiene desplazamiento horizontal contenido y acceso por teclado.

## FAQ

Seis preguntas: instalación, eventos gratuitos, QR/scanner, varios eventos, diferencia respecto de una ticketera y soluciones personalizadas. Las respuestas visibles y FAQPage provienen del mismo archivo de datos.

## PAGES

HOME: reconstruida.

PRIVACY: estructura nueva con breadcrumb; texto legal anterior preservado. Contiene datos pendientes de completar por Identifikte.

TERMS: misma conservación del texto y nueva presentación; también contiene datos legales pendientes.

THANK YOU: “Ya recibimos tu consulta.”, respuesta en un día hábil y enlaces a inicio/cómo funciona/planes. Noindex.

404: “Esta entrada no existe.”, navegación de recuperación y noindex. Archivo estático generado; falta verificar el estado HTTP real del hosting después de desplegar.

## MOBILE

Revisión visual a 320×740, 390×844, 768×1024 y 1440×1000. Ancho total sin desbordamiento horizontal en las cuatro vistas comprobadas. Hero y ticket se reorganizan; planes en secuencia; tabla contenida; menú desplegable; botón fijo con safe area.

Probado: apertura de menú, cierre con Escape y devolución del foco; navegación a planes; comparación expandida; FAQ con Enter. El CTA fijo se oculta al abrir navegación o intersectar contacto.

No se afirma prueba exhaustiva en todos los dispositivos, navegadores ni zooms.

## ANIMATIONS

Solo feedback de hover/foco y estado reversible de la demostración. FAQ/menú usan controles nativos o botones semánticos. Sin parallax, fondos animados o efectos de entrada por scroll. Reduced motion desactiva transiciones y scroll suave.

## SEO

Titles y descripciones únicos, canonical, Open Graph y Twitter/X, imagen social PNG 1200×630 creada desde SVG y logo oficial. Organization, SoftwareApplication, Service y FAQPage sin clientes/ratings inventados. Sitemap y robots existentes revisados; no incluyen gracias, 404 ni la antigua página de sistema visual.

## ANALYTICS

ID exclusivamente desde `PUBLIC_GA_MEASUREMENT_ID`; sin valor válido no carga GA. Eventos: CTA principal/móvil, ver planes, formulario y conversión. No se transmiten respuestas del formulario.

La conversión en gracias requiere un indicador de envío real en sessionStorage; una visita directa no la registra. Las restricciones de almacenamiento no bloquean la redirección. No se certificó recepción de eventos en una propiedad GA real.

## ACCESSIBILITY

HTML semántico, un main y H1 por página, enlaces con nombre, logos con alt, SVG conceptual descrito, iframe titulado, skip link, foco visible, estados aria-live, aria-expanded en menú y tabla con headers/caption/región enfocable. Colores oscuros con texto claro y enlaces verdes más oscuros en secciones claras.

Teclado, jerarquía e IDs comprobados; no equivale a certificación WCAG completa ni a auditoría exhaustiva de lector de pantalla.

## PERFORMANCE

Astro estático, sin framework de UI hidratado, vídeos ni imágenes de mapa pesadas. CSS compilado: aproximadamente 22 KB sin comprimir. Dos fuentes locales: aproximadamente 190 KB totales. Social PNG: aproximadamente 45 KB, no renderizada en el cuerpo de la home. Sin Tailwind ni runtime de animación.

Tally conserva su script externo oficial; su rendimiento/disponibilidad depende de un tercero. No se ejecutó Lighthouse ni se atribuyen puntuaciones o Core Web Vitals no medidos.

## OLD CODE REMOVED

Tras comprobar referencias:
- `src/pages/design-system.astro`.
- `src/styles/tokens.css`.
- Antiguo contenido de home, header, footer y global.css sustituido.
- `public/dark-map-bg.jpg` (aproximadamente 950 KB).
- `public/social-card.svg` reemplazado por PNG.
- `tailwindcss` y `@tailwindcss/vite`.

Los originales de marca se conservan. Los archivos anteriores versionados se pueden recuperar desde Git.

## FILES CREATED

- `src/components/AccessJourney.astro`
- `src/components/Contact.astro`
- `src/data/site.ts`
- `src/lib/tally-events.mjs`
- `scripts/build-social.mjs`
- `scripts/marketing.test.mjs`
- `public/fonts/manrope-regular.ttf`
- `public/fonts/manrope-bold.ttf`
- `public/fonts/OFL.txt`
- `public/social-card.png`
- `WEBSITE_REBUILD.md`

## FILES MODIFIED

- `README.md`
- `astro.config.mjs`
- `package.json`, `package-lock.json`
- `src/components/Header.astro`, `Footer.astro`
- `src/layouts/Layout.astro`
- `src/pages/index.astro`, `gracias.astro`, `404.astro`, `privacidad.astro`, `terminos.astro`
- `src/styles/global.css`

Todos dentro de identifikte-marketing.

## BUILD

`npm run build`: PASS, cinco páginas estáticas.

`npm test`: PASS, cinco pruebas:
1. SEO único, main/H1 y JSON-LD.
2. Enlaces internos/assets e IDs.
3. Coincidencia de las seis FAQs con schema.
4. Sitemap/robots.
5. Mensajes Tally: origen, ventana, formulario, payload válido y rechazo de mensajes no autorizados.

`git diff --check`: PASS (avisos de conversión LF/CRLF de Windows, sin errores de whitespace).

Revisión visual y pruebas locales no implican publicación ni validación end-to-end del formulario.

### Pendientes concretos antes de publicar

1. Completar razón social, CUIT, domicilio, email y jurisdicción donde los textos legales existentes dicen `[COMPLETAR POR IDENTIFIKTE]`.
2. Tally directo abre y muestra el formulario, pero el iframe no cargó en el navegador de prueba. Se implementó recuperación con mensaje y enlace directo, sin dejar un bloque blanco. Verificar embed en el dominio de destino.
3. Probar con autorización un envío real, recepción y redirección a /gracias. No se enviaron datos ficticios. Las pruebas de mensajes son locales, no un envío real.
4. El Tally existente contiene siete campos (incluido WhatsApp), no exactamente los seis pedidos. Su edición y la redirección al enviar desde la página externa requieren configuración en Tally.
5. Confirmar medición en GA si se habilita y configuración de hosting/404 al publicar.

## FINAL QUESTIONS

Valoración de diseño, no resultado de un estudio con usuarios:

¿PARECE UNA WEB HECHA POR IA? NO: narrativa específica de eventos, visuales conceptuales honestos y composición editorial propia.

¿PARECE PREMIUM SIN ESTAR RECARGADA? YES: espacio, tipografía coherente, superficies simples y acentos contenidos.

¿SE ENTIENDE IDENTIFIKTE RÁPIDAMENTE? YES: propuesta explícita en H1, subhead y recorrido del acceso. Pendiente validar comprensión con usuarios reales.

¿EL PRODUCTO SE DIFERENCIA DE UNA SIMPLE TICKETERA? YES: operación, roles, incidencias y revisión posterior tienen desarrollo propio.

¿LOS PRECIOS Y FEATURES COINCIDEN CON LA FUENTE CANÓNICA? YES: límites y comisiones publicados respetados; mensualidad Pro no inventada; Enterprise a medida.
