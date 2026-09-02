# IdentifiKte — Landing rebuild · Fase 4

## Estado

**PASS — Header + Hero implementados y verificados en build estático.**

Esta fase se limita al Header y al Hero de la landing pública. No se modificaron las secciones de capacidades, operación, audiencia, planes, FAQ, contacto ni las rutas de las aplicaciones.

## Header

- Logo oficial de IdentifiKte conservado.
- Navegación: Producto, Cómo funciona, Operación, Planes y FAQ.
- Acción secundaria: Iniciar sesión.
- CTA principal: Solicitar una demo.
- Menú móvil con botón accesible, `aria-expanded`, `aria-controls`, cierre con Escape y foco visible.
- CTA del header etiquetado para analítica local mediante `data-analytics`.

## Hero

- Eyebrow: `PLATAFORMA OPERATIVA PARA EVENTOS`.
- H1: `Gestioná eventos, accesos y operación desde un mismo lugar.`
- Subhead con asistentes, entradas y QR, acreditación, equipo e información posterior al evento.
- CTA principal: `Solicitar una demo`.
- CTA secundario: `Ver cómo funciona`.
- Microcopy de contacto con respuesta dentro de 1 día hábil.
- Visual conceptual reconstruido con HTML, CSS y SVG inline: flujo Registro → QR + acceso → Incidencia → Operación, sin métricas ficticias, fotos, gradientes ni paneles de dashboard simulados.

## Responsive y accesibilidad

- En desktop el hero usa dos columnas: propuesta a la izquierda y diagrama conceptual a la derecha.
- En móvil el contenido se apila, priorizando la propuesta y conservando la lectura del diagrama.
- Se mantienen foco visible, contraste, navegación por teclado y etiquetas semánticas.
- El enlace secundario apunta a la sección existente de Cómo funciona.

## Verificación

- `npm run build` completado correctamente.
- 6 páginas estáticas generadas.
- Se verificaron en `dist/index.html` el H1, el subhead, `Iniciar sesión` y `Solicitar una demo`.
- No se ejecutó una comparación visual automatizada contra una captura; queda como validación manual de navegador si se requiere.

## Archivos involucrados

- `identifikte-marketing/src/components/Header.astro`
- `identifikte-marketing/src/pages/index.astro`
- `identifikte-marketing/src/styles/global.css`
