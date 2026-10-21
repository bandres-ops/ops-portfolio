# IdentifiKte — Fase 8: auditoría final y checklist para Work

Fecha de revisión: 2026-10-20
Repositorio: `bandres-ops/ops-portfolio`
Proyecto: `06_IdentifiKte`

## Alcance y estado

La revisión se realizó sobre el árbol local de trabajo, no sobre una versión publicada. Rama `main`, commit base `a78a5810` (`feat(identifikte): refine navigation and finance workspace`), sincronizada con `origin/main` en ese commit al iniciar. Hay cambios locales anteriores de Fases 6 y 7, además de las correcciones de pruebas de esta fase. No se creó commit ni se hizo push o deploy.

No se modificaron datos, configuraciones, credenciales ni servicios productivos. `TEST_DATABASE_URL` no está configurada; las pruebas de integración que requieren PostgreSQL quedan bloqueadas y no se sustituye con ninguna base real. No se inspeccionó `.aws` ni se leyeron secretos.

## Matriz de hallazgos

| ID | Módulo / origen | Severidad e impacto | Evidencia y causa | Corrección / prueba | Estado y validación visual |
|---|---|---|---|---|---|
| F8-01 | API: `envHardening`, hallazgo de Fase 7 | P1: controles de inicio seguro | Las pruebas lanzaban Node con `spawnSync`; el entorno local puede devolver `EPERM` al crear procesos hijos y deja el error sin diagnóstico útil. No se reprodujo un defecto de validación del entorno. | La prueba ahora evalúa el módulo real en un contexto VM con `process.env` aislado y captura `process.exit`/mensajes. Conserva los casos de credenciales de pago obligatorias y almacenamiento persistente. 6/6 focalizadas; suite unitaria completa aprobada. | Resuelto y probado; no requiere inspección visual. |
| F8-02 | API: `publicRateLimiters`, hallazgo de Fase 7 | P1: protección ante abuso público | El test usaba `supertest`, que abre un socket; el entorno local devuelve `listen EPERM`. | La prueba invoca los middlewares reales con request/response de prueba y conserva los límites: 10 consultas de email y 20 validaciones de cupón antes de 429, sin Redis. 1/1 focalizada; suite completa aprobada. | Resuelto y probado; no requiere inspección visual. |
| F8-03 | Integración API y migraciones | P1: no se puede confirmar integración con PostgreSQL | `TEST_DATABASE_URL` no está configurada; el guardado de datos de prueba no es seguro sin una base efímera autorizada. | No se ejecutaron pruebas de integración ni migraciones. | Pendiente por infraestructura; no se usó producción. |
| F8-04 | Participantes y carnets, Fase 7 | P2: relación de persona, inscripción y credencial | La ficha usa registros vinculados por ID y organización; muestra pago, tipo de entrada y asistencia. Estados visuales conocidos se traducen; códigos desconocidos quedan neutrales. | Suite Admin completa y pruebas focalizadas de participantes/carnets. La API amplía el `SELECT` de las inscripciones ya vinculadas. | Corregido y probado en código; validación visual de Work pendiente. |
| F8-05 | Operación, staff y puntos de control, Fase 7 | P1/P2: antigüedad de datos y progreso | Frescura se distingue de estado administrativo; 199/200 no redondea a 100%; un punto completo no se cierra automáticamente. Staff sin ubicación no aparece como conectado, y coordenadas antiguas se rotulan como última ubicación conocida. | Suite Admin completa y pruebas focalizadas de frescura, presentación y progreso. No se cambiaron reglas de ubicación, permisos ni registros históricos. | Corregido y probado en código; mapa y jerarquía visual pendientes de Work. |
| F8-06 | Editor de carnets | P2: claridad del editor | El código ya ofrece lienzo, herramientas, fondo, propiedades y estado/publicación; a partir de `xl` usa tres columnas y en anchos menores se apila. No se implementó una reorganización nueva en Fase 8. | No se modificó el formato ni la emisión de QR. Build y pruebas del Admin. | Pendiente de validación visual; revisar densidad, orden móvil y protagonismo del lienzo. |
| F8-07 | Mapa operativo | P2: área útil y panel de equipo | El mapa ya cuenta con panel/navegador plegable, pestañas de staff y puntos, y capas conmutables en el código. La visibilidad real y posibles superposiciones dependen de viewport/interacción. | No se tocaron ubicaciones, rutas ni marcadores. | Pendiente de validación visual en desktop y móvil. |
| F8-08 | Página pública y formularios, Fase 6 | P1/P2: publicación y vista del participante | Hay pestañas Información, Inscripción y Vista previa, ruta protegida y pruebas focalizadas de apariencia/registro. No se inspeccionó una publicación real ni se alteraron formularios o respuestas históricas. | Mantener las pruebas existentes; validación estructural mediante Admin y build. | Pendiente de revisión de Work con evento borrador/publicado y formulario largo. |
| F8-09 | Navegación y permisos | P1: contexto y aislamiento | `App.jsx` conserva rutas protegidas para Participantes, Carnets, Finanzas y Superadmin; las rutas antiguas de asistencia/mapa redirigen a Operación en vivo y conservan parámetros contemplados por helpers. La ficha API filtra por organización y perfil. | Suite Admin y API unitaria. Esta inspección no sustituye pruebas de autorización contra DB. | Revisión estática aprobada en las rutas inspeccionadas; validación de rol/contexto en Work pendiente. |
| F8-10 | Bundle Admin | P3: carga inicial | Build registra un chunk `vendor` de aproximadamente 548 kB sin minificar, por encima del umbral informativo de Vite. Las páginas principales ya están cargadas por ruta con `lazy()`, y hay chunks específicos de mapas, gráficos, scanner y React. | No se dividió `vendor` a ciegas: no hay análisis de composición que demuestre una división segura o una mejora de carga. | Pendiente de perfilado; warning no bloquea el build. |
| F8-11 | Responsive y accesibilidad | P2 | Las clases y pruebas de componentes permiten revisar estructura, pero no hay inspección autenticada en navegador ni mediciones de viewport en esta ejecución. | No se declara conformidad WCAG 2.2 AA ni aprobación responsive. | Pendiente de Work. |

## Validaciones técnicas

- API unitarias: `npm run test:unit` — **161 archivos, 743 pruebas aprobadas**.
- Admin: suite completa serializada — **66 archivos, 259 pruebas aprobadas**.
- Build Admin: aprobado; Vite informa chunk `vendor` de 548.19 kB sin minificar (167.29 kB gzip).
- Lint Admin: 0 errores, 106 advertencias.
- Build API: verificación aprobada (309 archivos).
- Lint API: 0 errores, 97 advertencias. ESLint focalizado de los dos tests modificados también aprobado.
- `git diff --check`: aprobado, sin errores de whitespace.
- Integración API/PostgreSQL: no ejecutada; `TEST_DATABASE_URL` no está configurada.
- Auditoría visual: no realizada en esta fase; se reserva para el navegador real con Work.

## Seguridad: alcance y límites

- Revisión estática de las rutas de Admin inspeccionadas: Participantes/Carnets y Finanzas requieren roles de organización; la bandeja financiera superadmin requiere alcance `superadmin`. Las rutas antiguas de asistencia y mapa redirigen al espacio operativo del evento.
- La consulta de inscripciones de la ficha de participante limita por organización y perfil; no se agregó una asociación por nombre o correo.
- No se ejecutó una prueba dinámica de autorización contra PostgreSQL por falta de una base de prueba. No se hizo pentest ni se validó una sesión productiva en navegador.
- No se alteraron permisos, credenciales, pagos, QR, carnets, ubicaciones, inscripciones ni eventos. No se accedió a `.aws` ni se mostró contenido de secretos.
- Los controles de pago, webhooks y soporte no se modificaron en esta fase; los casos de regresión existentes se ejecutan mediante pruebas automatizadas, pero no se realizaron transacciones.

## Preparación para auditoría visual con Work

### Identificación de la versión

Antes de capturar pantallas, registrar:

1. SHA del commit desplegado que informa GitHub/Cloudflare/Render/Vercel para cada superficie.
2. Rama y estado del árbol local. No asumir que este árbol local está desplegado.
3. URL del Admin y URL pública/participante que efectivamente correspondan al deploy.
4. Fecha y hora de la inspección.

Si la plataforma no muestra el SHA servido, dejarlo como no verificado; no inferirlo por similitud visual.

### Roles y acceso

Revisar las rutas visibles para Owner, Admin y Staff; usar una cuenta Superadmin autorizada para la consola de plataforma y un flujo/cuenta de participante para la superficie participante. No pedir ni copiar contraseñas o tokens en texto; iniciar sesión directamente en el navegador del usuario. No realizar operaciones que creen, editen, publiquen, paguen, reembolsen, emitan, escaneen, resuelvan o borren datos reales.

### Pantallas a recorrer

- Inicio y Dashboard; selector/listado y gestión de eventos.
- Preparar, Gestionar y Operar dentro de un evento; contexto/selector de evento.
- Página pública: Información, Inscripción, Vista previa; página ya publicada y borrador.
- Formularios de inscripción simples y extensos; resumen de precio gratuito y pago sin completar una transacción.
- Participantes, ficha, inscripciones vinculadas, asistencia y accesos a Carnets.
- Diseño de carnets: lista, editor, lienzo, fondo, propiedades, reverso, borrador y versión publicada usando datos sintéticos.
- Staff, asignación, permisos visibles y estados de conectividad.
- Operación en vivo: Resumen, Mapa, Puntos de control, asistencia, alertas/incidentes, actividad y panel de staff.
- Reportes, Cobros y liquidaciones, pagos online y estados estimados/confirmados sin iniciar una acción financiera.
- Workspace, seguridad de cuenta/organización, integraciones y soporte.
- Superadmin: organizaciones, incidencias financieras y controles de acceso.
- Sitio o aplicación participante: descubrimiento, registro/inscripción y visualización de entradas, sin completar un pago real.

### Escenarios

- Organización con eventos y organización vacía.
- Evento borrador, publicado y finalizado; inscripciones abiertas y cerradas.
- Página pública con y sin portada, formulario largo, mapa, contactos y avisos.
- Evento gratuito y pago (sin enviar checkout ni cargo).
- Mercado Pago conectado/desconectado representado por datos de prueba o estado de solo lectura.
- Staff reciente, offline y con última ubicación conocida; nunca conceder permisos de ubicación para la prueba.
- Punto logístico sin asistencia; punto con asistencia en 199/200 y 200/200 usando fixtures/no producción.
- Carnet sin emitir, emitido y QR de muestra con datos sintéticos.
- Soporte vacío, caso abierto y caso resuelto en un entorno de pruebas, sin crear casos reales.

### Viewports obligatorios

Inspeccionar 1920, 1440, 1280, 1024, 768, 390, 360 y 320 px. En cada pantalla relevante verificar sidebar, navegación móvil, scroll global, tablas, formularios, mapas, drawers, modales, widget de soporte, áreas seguras y tamaño táctil. No inferir que un viewport fue validado por cambiar solo el tamaño de la ventana sin revisar su contenido e interacciones.

### Criterios visuales y accesibilidad

- Manrope, tema oscuro, verde y tokens coherentes; jerarquía visual por tarea, no por decoración.
- Evitar tarjetas anidadas, densidad innecesaria, huecos grandes, badges repetidos y controles tapados.
- Confirmar textos de estado comprensibles; separar estado administrativo, frescura de datos y conectividad.
- Comprobar foco visible, teclado, etiquetas, nombres accesibles, orden de lectura, contraste y cierre de overlays. Registrar incumplimientos concretos; no afirmar WCAG AA sin pruebas suficientes.

### Registro de evidencias

Por defecto, inspección de solo lectura. Para cada defecto registrar: ID, URL/ruta, SHA desplegado, rol, viewport, estado/datos visibles (sin PII), pasos reproducibles, resultado esperado, resultado observado, captura y severidad. Ocultar correo, teléfono, tokens, QR personales, referencias financieras y ubicaciones precisas antes de guardar o compartir capturas. Separar errores de contenido/datos, defectos visuales y permisos.

## Pendientes mínimos antes de declarar completa la renovación

1. Ejecutar esta checklist visual en Work sobre un SHA desplegado identificado.
2. Ejecutar pruebas de integración contra una base efímera autorizada cuando `TEST_DATABASE_URL` esté disponible.
3. Perfilar el chunk grande antes de decidir una división adicional.
4. Resolver los defectos reproducibles encontrados por Work y validar el ciclo de publicación fuera de producción.
