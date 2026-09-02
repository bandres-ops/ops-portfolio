# LANDING REBUILD — FASE 1

Auditoría de la web comercial de IdentifiKte y mapa de demolición controlada.
Esta fase no define el diseño final ni cambia planes, logo, colores oficiales,
rutas de producto o lógica de negocio.

## STATUS

**PARTIAL** — La auditoría y el inventario quedan documentados y el marketing
compila. El checkout actual ya contiene un rebuild visual anterior a esta fase;
por eso no se lo vuelve a diseñar ni se agrega una nueva home temporal. La
demolición completa de visuales activos queda para las fases que los reemplacen.

## CURRENT STACK

**FRAMEWORK:** Astro 7, salida estática.

**CSS:** `src/styles/global.css` y Tailwind Vite disponible en la configuración.
El marketing actual usa CSS propio en la home; las páginas legales todavía
conservan clases/utilidades de Tailwind.

**UI:** Astro components y HTML semántico; no hay framework UI ni librería de
iconos usada por la home.

**ANIMATION:** No hay librería de motion activa. El sistema heredado de reveal y
GSAP fue retirado en el rebuild previo. Solo quedan transiciones pequeñas,
menú móvil y soporte `prefers-reduced-motion`.

**MARKETING PATH:** `06_IdentifiKte/identifikte-marketing`.

**CONFIG:** `astro.config.mjs` declara `site: https://www.identifikte.app` y
usa `@tailwindcss/vite`.

## CURRENT ROUTES

| Route | Current Purpose | Action |
|---|---|---|
| `/` | Landing comercial | Keep runtime; rebuild visual por fases posteriores |
| `/privacidad` | Política legal | Keep |
| `/terminos` | Términos de servicio | Keep; revisar placeholders legales |
| `/gracias` | Estado posterior a consulta | Keep; confirmar redirect del proveedor externo |
| `/404` | Fallback estático | Keep |

No existe una página local de `/precios` ni `/contacto`; pricing y contacto
están dentro de la home.

## AI SLOP FOUND

El baseline anterior mostraba patrones de landing SaaS genérica: headline
grande de promesa, composición hero con dashboard flotante, tarjetas de métricas,
grids repetidos, mockups, gradients/glows, reveal global, blur decorativo y
dependencia GSAP. Esos patrones fueron encontrados en la versión previa mediante
el diff del commit anterior y en `Welcome.astro`; no se deben reintroducir.

| Pattern | Location / Evidence | Severity | Action |
|---|---|---:|---|
| Starter visual con gradients y blur | `src/components/Welcome.astro` eliminado | High | Delete; no reutilizar |
| Dashboard/card composition como narrativa | home histórica y `index.astro` previo | High | Rebuild later |
| Nested metric/feature cards | home histórica | Medium | Recompose later |
| Scroll reveal/GSAP | home histórica; dependencia eliminada | High | No reintroducir |
| Inter como default externo | layout/home histórica | Medium | Review in Phase 3 |
| Headline de promesa amplia | home histórica | Medium | Rewrite in Phase 2 |
| Grids de features y CTA repetidos | home histórica | Medium | Simplify later |
| “Más elegido” sin evidencia comercial | pricing actual | Medium | Validate before publishing |

La home actual de este checkout ya no usa gradients CSS, glassmorphism,
parallax, marquee, contadores, logos falsos ni testimonios inventados. La
grilla sutil y el verde forman parte de la dirección de marca actual, pero la
paleta final se revisará en Fase 3.

## HERO AUDIT

**CURRENT MESSAGE:** “Gestioná tu evento de principio a fin.”, con registros,
entradas, acreditación y operación en vivo.

**CLARITY:** Mejor que el baseline porque identifica el ciclo operativo; todavía
debe validarse contra la estrategia comercial de Fase 2 y contra evidencia real.

**AI-SLOP:** El riesgo principal es el visual de producto sintetizado con ruta,
feed y métricas representativas. No debe convertirse en un dashboard decorativo
ni presentarse como captura de producto real.

**ACTION:** REBUILD COMPLETELY — conservar solo el concepto de control del ciclo,
no su composición, copy definitivo ni visual.

## SECTION AUDIT

| Name | Purpose | Useful content | Visual quality / AI slop | Commercial value | Action |
|---|---|---|---|---|---|
| Hero | Explicar propuesta y activar demo | Ciclo operativo, CTA, acceso a login | Rebuild previo; riesgo de dashboard falso | High | REBUILD |
| Statement | Dar contexto de ciclo de vida | Antes/durante/después | Texto editorial útil; no debe repetir hero | Medium | MERGE |
| Cómo funciona | Narrar preparación, operación y cierre | Tres etapas | Estructura de cards/icons heredable solo conceptualmente | High | REBUILD |
| Capacidades | Ordenar módulos reales | Registros, ventas, operación, datos, extensiones | Lista lineal preferible a feature dump | High | REBUILD |
| Operación | Diferenciarse de una ticketera | Staff, alertas, mapa, sincronización | Visual SVG simulado; no venderlo como captura real | High | REBUILD |
| Audiencia | Orientar casos de uso | Festivales, congresos, recurrentes | Listado simple; validar segmentos | Medium | REWRITE |
| Planes | Conversión comercial | Standard, Pro, Enterprise | “Más elegido” requiere evidencia | High | KEEP FUNCTION / REBUILD UI |
| FAQ | Resolver objeciones | QR, eventos, varios eventos, custom | Semántica buena; contenido debe validar legal/comercial | Medium | KEEP CONTENT / REVIEW |
| Contacto | Capturar lead | CTA a Tally | No hay formulario local ni estado propio | High | KEEP FUNCTION / REPLACE UI LATER |

## VISUAL COMPONENTS

### REPLACE

- `src/pages/index.astro` como composición visual monolítica.
- `hero`, `flow-board`, `flow-route`, `step`, `plan`, `operation-view` y sus
  equivalentes CSS como sistema visual final.
- Visuales SVG simulados cuando el producto real no los provea como captura.

### SAFE TO REUSE FUNCTIONALLY

- `src/layouts/Layout.astro`: canonical, meta tags, robots y schema base.
- `src/components/Header.astro`: navegación, login y comportamiento de menú,
  sujeto a nueva arquitectura visual.
- `src/components/Footer.astro`: enlaces legales y navegación.
- Link al formulario externo Tally y link de login, previa confirmación de
  configuración de producción.
- `public/robots.txt` y `public/sitemap.xml`.
- Contenido legal de privacidad y términos, con revisión de datos pendientes.

### DELETE WHEN REPLACED

- Composición visual activa de la home.
- CSS específico de hero, steps, cards de planes y dashboard simulado.
- `social-card.svg` si la dirección de marca de Fase 3 define otra tarjeta.
- Cualquier preview SVG que sea reemplazado por una fuente real del producto.

### DEAD AND REMOVED NOW

Eliminados con evidencia de no-importación y sin referencias activas:

- `src/components/Welcome.astro`.
- `src/components/Button.astro`.
- `src/assets/astro.svg`.
- `src/assets/background.svg`.
- Dependencia `gsap` de `package.json` y `package-lock.json`.

## CARDS

**TOTAL TYPES:** board/flow, steps, plans, operation panels y legales heredadas.

**UNNECESSARY:** cards usadas solo para iconos, profundidad o métricas sin
contexto; deben convertirse en filas, grupos semánticos o visuales de producto.

**NESTED:** Sí, en el baseline histórico.

**ACTION:** reducir superficies con borde/radius y reservar paneles para
información operativa que realmente necesite separación.

## COLOR AUDIT

**BRAND COLORS:** logo oficial y verde IdentifiKte; negro/verde oscuro y blanco
suave presentes en el sistema actual.

**LEGACY COLORS:** neutros de Tailwind de las páginas legales y valores
intermedios del diseño anterior.

**AI-SLOP COLORS:** violetas, azules/violetas, pink, cyan y glows de gradiente
del starter histórico. No deben volver a la landing.

No se modificó el logo ni se certificó una paleta final nueva.

## TYPOGRAPHY

**CURRENT FAMILY:** `Arial, Helvetica, sans-serif` en la home actual; las páginas
legales dependen de la pila/utilidades Tailwind.

**WEIGHTS:** 400/500/700 en CSS propio, con títulos grandes y tracking negativo.

**ISSUES:** jerarquía sobredimensionada heredada, riesgo de que todo compita y
uso de clases tipográficas distintas entre home y legales.

**ACTION FOR PHASE 3:** REVIEW — no instalar ni elegir fuente final en Fase 1.

## ANIMATION AUDIT

**USEFUL:** apertura/cierre del menú móvil; transiciones de foco/hover pequeñas.

**DECORATIVE:** reveal global, lift de cards, glow y motion del baseline.

**REMOVE LATER:** cualquier transición amplia de componentes visuales que no
explique estado o interacción.

**REMOVED NOW:** GSAP y el observer/reveal heredado.

Regla para fases futuras: animar solo una interacción, cambio de estado,
orientación, feedback o demostración real del producto.

## ASSETS

### LOGO — KEEP

`public/identifikte-logo-blanco.svg`, `identifikte-logo-horizontal.svg`,
`identifikte-isotipo.svg`, variantes PNG y favicons. No fueron modificados.

### PRODUCT SCREENSHOTS

No hay screenshots de producto confiables claramente identificadas dentro del
marketing actual. `dark-map-bg.jpg` es un asset visual grande y no tiene uso en
la composición actual; queda clasificado **POSSIBLY UNUSED / UNKNOWN** y no se
elimina hasta confirmar su uso histórico y de despliegue.

### DECORATIVE OLD ASSETS

`social-card.svg` es un asset nuevo del checkout anterior, no una fuente de
producto. Los SVG del starter fueron decorativos y están eliminados.

### DEAD ASSETS REMOVED

`src/assets/astro.svg` y `src/assets/background.svg`, confirmados sin
referencias, fueron eliminados.

## COPY AUDIT

**USEFUL FACTUAL:** registros, entradas, QR, scanner/check-in, staff, eventos,
operación en vivo, incidencias, checkpoints, GPS, métricas, exportaciones,
integraciones y modalidades Standard/Pro/Enterprise.

**GENERIC:** “de principio a fin”, “más control”, “operación clara”, “una base
sólida” y “para operaciones reales”. Son útiles como dirección, no como copy
final sin validación.

**OUTDATED:** frases del baseline que presentaban la plataforma como un conjunto
de dashboards o una promesa genérica de startup.

**UNVERIFIED CLAIMS:** métricas de ejemplo como 1.248, 18 personas, 6
dispositivos, y etiquetas como “Más elegido”. No usar como prueba social ni
resultado real.

No se reescribe copy en esta fase.

## PRODUCT VALUE INVENTORY

### BEFORE EVENT

Eventos, registros, formularios básicos/avanzados, entradas, pagos, asistentes,
permisos y configuración de staff.

### DURING EVENT

QR, scanner/check-in, staff, Live Operations, mapa, GPS, checkpoints, rutas,
incidentes, alertas y timeline.

### AFTER EVENT

Métricas esenciales, analytics avanzados/operacionales, reportes post-evento,
exportaciones avanzadas, historial, auditoría y delivery post-evento.

## PLAN SOURCE OF TRUTH

**FILE:** `06_IdentifiKte/docs/FINAL_COMMERCIAL_PLAN_MATRIX.md` para la matriz
certificada; runtime canónico en
`identifikte-events-api/src/services/billing/featureEntitlementService.js`,
resuelto por `planResolutionService.js` y tabla `plans`.

**PLANS FOUND:** Standard, Pro, Enterprise; aliases históricos no son nuevos
planes customer-facing.

**DO NOT MODIFY:** YES. La home actual contiene copy/precios simplificados; no
es una fuente de verdad y debe sincronizarse en una fase comercial posterior.

## FUNCTIONAL INFRASTRUCTURE

**FORM:** No hay formulario local; la captura usa Tally externo
(`https://tally.so/r/EkV9lo`). El motor de envío y redirect pertenecen al
proveedor y deben verificarse en producción.

**ANALYTICS:** GA4 es opcional por `PUBLIC_GA_MEASUREMENT_ID` y los CTA emiten
eventos mediante delegación; no hay helper dedicado. No agregar GA nuevo en
Fase 1.

**SEO:** Layout centralizado con title, description, canonical, OG/Twitter,
Organization, SoftwareApplication y FAQPage en home.

**ENV:** `PUBLIC_GA_MEASUREMENT_ID`.

**REUSABLE:** navegación, metadata, legal, sitemap/robots y enlaces funcionales.

## SEO CURRENT STATE

**TITLE:** dinámico por layout y página.

**DESCRIPTION:** presente.

**OG:** presente, usando `public/social-card.svg`.

**ROBOTS:** `public/robots.txt` y meta robots presentes.

**SITEMAP:** `public/sitemap.xml` presente con home y legales.

**SCHEMA:** Organization en páginas; SoftwareApplication en home; FAQPage en
home. Revisar datos legales antes de producción.

## ROUTE ACTION PLAN

| Route | Current Purpose | Keep/Rebuild/Delete |
|---|---|---|
| `/` | Comercial | Keep route / rebuild by phases |
| `/privacidad` | Legal | Keep |
| `/terminos` | Legal | Keep / review placeholders |
| `/gracias` | Post-lead | Keep / validate provider redirect |
| `/404` | Error fallback | Keep |

## DEPENDENCIES

### KEEP

- Astro.
- Tailwind Vite integration while legal pages depend on it.
- Dependencias lockeadas de producción del marketing.

### REMOVE LATER

- Tailwind/Vite solo cuando las páginas legales dejen de depender de sus
  utilidades, y después de validar build.

### REMOVED NOW

- `gsap`, sin imports activos.

## FILES REMOVED

`src/components/Welcome.astro`, `src/components/Button.astro`,
`src/assets/astro.svg`, `src/assets/background.svg`.

## FILES MODIFIED

En el checkout previo: `package.json`, `package-lock.json`, `Layout.astro`,
`Header.astro`, `Footer.astro`, `index.astro` y `global.css`.

## DOCUMENTATION CREATED

`06_IdentifiKte/docs/landing-rebuild-phase-1.md`.

## DO NOT REUSE VISUALLY

1. El hero/dashboard y la composición actual de la home.
2. Gradients violetas, glows, blur decorativo y glassmorphism.
3. Cards anidadas para features, métricas o profundidad.
4. Browser/device mockups y visuales simulados presentados como producto real.
5. Reveal global, GSAP, hover-lift, parallax, counters y motion ornamental.
6. Tipografía, spacing, radios y jerarquía heredados como sistema final.
7. Claims numéricos de ejemplo y “Más elegido” sin evidencia.

## SAFE TO REUSE FUNCTIONALLY

1. Layout SEO, canonical, robots, sitemap y schema base.
2. Header/footer, navegación, login y menú móvil.
3. Enlace Tally para captación y página `/gracias`, pendiente de verificar el
   redirect real.
4. Contenido legal de privacidad y términos, sujeto a completar placeholders.

## DELETE WHEN REPLACED

1. CSS y markup visual activo de la home.
2. Previews SVG que no correspondan a capturas o superficies reales del
   producto.
3. `dark-map-bg.jpg` y `social-card.svg` si se confirma que no tienen
   consumidores o son reemplazados por dirección de marca posterior.

## BUILD

**INSTALL:** `npm ci --ignore-scripts` — PASS.

**LINT:** no existe script de lint en `package.json`.

**TYPECHECK:** no existe script dedicado; Astro generó tipos durante build.

**BUILD:** `npm run build` — PASS; cinco páginas estáticas generadas.

## SCOPE

**NEW HERO IMPLEMENTED:** NO en esta fase.

**NEW LANDING IMPLEMENTED:** NO en esta fase.

**NEW TYPOGRAPHY CHOSEN:** NO.

**NEW ANIMATIONS ADDED:** NO.

**LOGO MODIFIED:** NO.

**BRAND COLORS MODIFIED:** NO.

**PRICING MODIFIED:** NO.

**OTHER IDENTIFIKTE PRODUCTS MODIFIED:** NO.

## FINAL VERDICT

**¿LA LANDING ACTUAL TIENE AI-SLOP?** YES — principalmente en el baseline
visual previo y en el riesgo de volver a usar previews sintéticos como producto.

**¿HAY ELEMENTOS VISUALES QUE DEBAN SER COMPLETAMENTE DESCARTADOS?** YES.

**¿HAY INFRAESTRUCTURA FUNCIONAL ÚTIL QUE PUEDA REUTILIZARSE SIN ARRASTRAR EL
DISEÑO?** YES.

**¿EL PROYECTO ESTÁ LISTO PARA PASAR A FASE 2 — ESTRATEGIA COMERCIAL Y
ARQUITECTURA DE CONTENIDO?** YES, con la salvedad de validar claims, el source
of-truth de pricing en runtime y el comportamiento del formulario externo.

### FASES POSTERIORES

- Fase 2: estrategia comercial y arquitectura de contenido.
- Fase 3: dirección de arte y sistema visual.
- Fases 4–10: header/hero, ciclo operativo, producto, casos, planes, FAQ y
  conversión.
- Fase 11: mobile.
- Fase 12: motion con propósito.
- Fase 13: SEO, páginas y analytics definitivo.
- Fase 14: QA final.
