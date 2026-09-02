# LANDING REBUILD — FASE 3

Dirección de arte y sistema visual base. Esta fase no implementa la nueva home ni secciones comerciales.

## STATUS

**PASS** — Se definieron tokens, jerarquía, espaciado, layout, superficies, controles, responsive, accesibilidad y guardrails anti-AI. El sandbox interno vive en `/design-system`, tiene `noindex`, no está en sitemap ni en la navegación pública.

## ART DIRECTION

IdentifiKte debe sentirse como software serio de operación de eventos: preciso, usable, contemporáneo y confiable. La proporción buscada es 75% sobriedad y 25% tecnología. Producto y estados tienen prioridad sobre decoración.

## DESIGN PRINCIPLES

1. El contenido y la operación dictan la composición.
2. Usar bordes, contraste y aire antes que sombras o efectos.
3. El verde orienta acciones y estados; no funciona como glow permanente.
4. Una card solo existe cuando delimita un objeto real.
5. El alineamiento izquierdo es la base; el centrado es intencional.
6. Un visual conceptual debe declararse como diagrama, nunca como UI real.

## BRAND PALETTE

PRIMARY: `#12C981`, valor identificado en logo/isotipo.

DARK: `#07100E`.

LIGHT: `#F0F3EF`.

NEUTRALS: `#E4EBE6`, `#C7D2CC`, `#5F6C65`, `#87948D`.

No se agregan violetas, magenta, cyan glow, pink ni gradients de marca.

## STATUS COLORS

SUCCESS: `#12C981`

WARNING: `#D99B20`

ERROR: `#D7524A`

INFO: `#397DBE`

NEUTRAL: `#87948D`

Son colores funcionales, no branding.

## TYPOGRAPHY

DISPLAY: system sans sobria, sin display ornamental.

BODY: `Arial, Helvetica, sans-serif`.

SOURCE: stack local/sistema disponible; no se agrega fuente remota.

WHY: cobertura de español, acentos, números, rendimiento y disponibilidad sin nueva licencia. Se revisará con muestras reales en fases posteriores.

WEIGHTS: 400, 500, 600 y 700.

## TYPE SCALE

DISPLAY 1: `clamp(3.3rem, 7vw, 6.6rem)`

DISPLAY 2: `clamp(2.7rem, 5.4vw, 5.2rem)`

H1: `clamp(2.5rem, 4.6vw, 4.6rem)`

H2: `clamp(2rem, 3.6vw, 3.5rem)`

H3: `1.35rem`

BODY LARGE: `1.125rem`; BODY: `1rem`; SMALL: `.875rem`; LABEL: `.75rem`; CAPTION: `.6875rem`.

Line-height: 1.08 para titulares y 1.65 para cuerpo. Tracking negativo solo de forma moderada.

## GRID

MAX WIDTH: `1240px`.

COLUMNS: 12 columnas conceptuales en desktop; split de 2 columnas cuando el contenido lo justifica.

GUTTERS: `clamp(18px, 4vw, 48px)`.

El sistema permite split, editorial, full-bleed puntual, listas, timelines y comparativas sin encerrar todo en cards.

## BREAKPOINTS

Mobile hasta 560px; tablet 561–900px; desktop desde 901px; wide limitado por max-width.

## SPACING SCALE

`4, 8, 12, 16, 24, 32, 48, 64, 96, 128px` mediante tokens `--space-*`.

## SURFACES

LIGHT: `#F0F3EF`; SOFT: `#E4EBE6`; DARK: `#07100E`; BRAND: `#12C981` solo para acción/progreso/confirmación.

## BORDER SYSTEM

Línea neutral de 1px: `#C7D2CC` en claro y `#25342F` en oscuro. Preferir líneas frente a contenedores decorativos.

## RADIUS SYSTEM

SMALL: `2px` para botones compactos.

MEDIUM: `6px` para inputs y grupos.

LARGE: `10px` para screenshots/cards que realmente delimitan un objeto.

Las secciones no tienen radius por defecto.

## SHADOW POLICY

Default `none`; una sombra de separación solo si borde y contraste no alcanzan. Nunca glow ni sombra repetida.

## BUTTONS

PRIMARY: verde, texto oscuro, borde verde, mínimo 44px, sin glow ni gradient.

SECONDARY: borde neutral o superficie sutil.

TEXT: enlace de baja jerarquía para navegación o explicación.

STATES: default, hover, active, focus-visible, disabled y loading; sin lift generalizado.

## LINKS

Nav, inline, footer y text CTA comparten foco visible. El subrayado o cambio de borde señala interacción.

## FORMS

Labels siempre visibles; input/select/textarea con superficie simple, helper, error, disabled y focus. No usar placeholder como label ni inputs glass.

## ICONOGRAPHY

Sin dependencia de icon library. SVGs de pocos trazos, stroke consistente y función clara. Prohibido icono → cuadrado → card para cada feature.

## SCREENSHOT TREATMENT

Capturas reales, crop intencional, fondo limpio y borde discreto. Device frame solo cuando explica contexto, como un scanner móvil. Nunca UI inventada presentada como producto real.

## PHOTOGRAPHY DIRECTION

Solo fotografía real de eventos, staff, accesos y operación en contexto. Evitar stock corporativo, multitudes artificiales y composiciones generadas.

## DIAGRAM STYLE

Líneas simples, estados, flechas, labels y bloques planos. Sin 3D, glass, pseudo-dashboards ni mapas usados como wallpaper.

## QR VISUAL LANGUAGE

Estados: registro → acceso → QR → scan → validación → check-in. El estado se explica con texto, icono y color funcional.

## INCIDENT VISUAL LANGUAGE

Estados: creado → asignado → en atención → resuelto. Mostrar responsable, prioridad, evidencia e historial cuando exista.

## LIVE OPERATIONS VISUAL LANGUAGE

Mapa, presencia, GPS, checkpoints, rutas y alertas deben sentirse herramientas de trabajo, no decoración.

## RESPONSIVE PRINCIPLES

En mobile se recomponen columnas, gutters y tablas; no se oculta información esencial. Touch targets de 44px. CTA sticky futuro con `env(safe-area-inset-bottom)`.

## ACCESSIBILITY

CONTRAST: WCAG AA como objetivo.

FOCUS: `:focus-visible` distintivo; nunca eliminar outline sin reemplazo.

TOUCH TARGETS: mínimo aproximado de 44px.

REDUCED MOTION: `prefers-reduced-motion: reduce` obligatorio.

Estados no dependen exclusivamente del color y los controles usan HTML semántico.

## MOTION PRINCIPLES

Motion solo confirma, explica, conecta estados, orienta o entrega feedback. Tokens: fast 120ms, normal 180ms, slow 260ms.

## ALLOWED MOTION

Transición QR/check-in, cambio de estado de incidencia y apertura accesible de FAQ, a implementar en fases posteriores.

## BANNED MOTION

Reveal global, text reveal palabra por palabra, parallax, marquee infinito, objetos flotantes, cursor effects, gradients animados, blobs y particles.

## LAYOUT RECIPES

1. TEXT + PRODUCT VISUAL.
2. EDITORIAL SPLIT.
3. NUMBERED TIMELINE.
4. FULL-WIDTH DARK OPERATION.
5. COMPARISON ROW.
6. TEXT-ONLY BREATHER.

## AI-SLOP GUARDRAILS

NEVER: hero genérico con gradient, glass panels, feature icon cards, nested cards, navbar pill flotante, fade-up en cada sección, fake dashboards, glow, eyebrows en cápsula, 3-card repetition o Inter por defecto sin justificación.

## SANDBOX

PATH: `/design-system` → `src/pages/design-system.astro`

NOINDEX: YES

IN SITEMAP: NO

RESPONSIVE: PASS — apila a 760px y conserva controles legibles.

ACCESSIBILITY: PASS — headings, labels, foco, roles de color y controles teclables incluidos.

## CSS ARCHITECTURE

`src/styles/tokens.css` contiene variables semánticas. `global.css` importa tokens y mantiene compatibilidad con home/legal. El sandbox usa estilos locales sin crear una librería genérica.

## TOKENS CREATED

Color brand/dark/light/neutral/status, type scale, line-height, spacing, radii, shadows, motion, container y gutters.

## FILES CREATED

- `06_IdentifiKte/identifikte-marketing/src/styles/tokens.css`
- `06_IdentifiKte/identifikte-marketing/src/pages/design-system.astro`
- `06_IdentifiKte/docs/landing-rebuild-phase-3.md`

## FILES MODIFIED

- `06_IdentifiKte/identifikte-marketing/src/styles/global.css` — import y aliases compatibles.

## DEPENDENCIES ADDED

Ninguna.

## DEPENDENCIES REMOVED

Ninguna adicional; GSAP ya había sido retirado por estar muerto.

## BUILD

INSTALL: No requerido; no cambiaron dependencias.

BUILD: PASS — Astro generó 6 páginas, incluida `/design-system`.

## SCOPE

NEW HOME IMPLEMENTED: NO

NEW HERO IMPLEMENTED: NO

BEFORE/DURING/AFTER IMPLEMENTED: NO

QR SECTION IMPLEMENTED: NO

PRICING IMPLEMENTED: NO

ANIMATIONS IMPLEMENTED: NO, salvo estados mínimos del sandbox.

LOGO MODIFIED: NO

BRAND COLORS REDEFINED: NO; solo se tokenizaron valores existentes.

PRICING MODIFIED: NO

OTHER PRODUCT CODE MODIFIED: NO

## FINAL QA

¿EL SISTEMA VISUAL PARECE UN TEMPLATE SaaS GENÉRICO? NO.

¿HAY GRADIENTS DECORATIVOS? NO.

¿HAY GLASSMORPHISM? NO.

¿HAY CARDS DENTRO DE CARDS? NO.

¿HAY PILL/BADGE ADDICTION? NO.

¿SE USÓ INTER POR DEFECTO SIN JUSTIFICACIÓN? NO.

¿EL SISTEMA PUEDE SOPORTAR UNA LANDING EDITORIAL SIN DEPENDER DE CARDS? YES.

¿LA DIRECCIÓN VISUAL SE SIENTE PROPIA DE IDENTIFIKTE? YES.

¿ESTÁ LISTO PARA PASAR A FASE 4 — HEADER + HERO? YES.

Motivo: existe una base semántica, sobria y responsive con guardrails claros; la home no fue reemplazada ni se agregaron secciones prematuras.
