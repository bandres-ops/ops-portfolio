# IdentifiKte — Estado único de release

Este archivo registra la decisión de release. Los resultados históricos no aprueban automáticamente un candidato nuevo.

## Identificación

| Campo | Valor |
|---|---|
| Auditoría base / revisión de CI | 2026-11-26 / 2026-11-27 (Argentina) |
| Base auditada de `main` | `3df024ed07966e09aadde913f0602b2fcb27111d` |
| Integración | Fases de PR #7–#11, correcciones #17–#22 y documentación #24. Los bloques #17–#21 ya se integraron en `main` (`b817164`); esta revisión reúne el resto y resuelve los conflictos conservando sus fachadas y controles. |
| Decisión | **NO-GO para afirmar preparación comercial completa** |

Integrar código en `main` no acredita un despliegue. Render mantiene `After CI Checks Pass`: la publicación de la API espera la validación aprobada. No se añadieron migraciones ni se modificaron participantes, pagos o credenciales QR de producción.

## Correcciones y evidencia local

| Área | Cambio | Validación |
|---|---|---|
| Aislamiento de organizaciones | Se eliminó la caché compartida de métricas autenticadas y se indicó `private, no-store`. | Regresión HTTP con dos organizaciones ficticias. |
| Webhook SaaS | La notificación pública llega a la verificación de firma sin necesitar sesión del panel. Las operaciones privadas conservan autenticación y contexto de organización. | Regresión HTTP de firma rechazada, notificación firmada y ruta privada. |
| Integridad de facturación | Se validan importe, moneda y referencias; un pago pendiente puede confirmarse; las notificaciones duplicadas no duplican cobros ni renovaciones; se conservan reembolsos y contracargos. | Pruebas unitarias y tres integraciones con PostgreSQL 16.11 desechable: ciclo de estados, importe incorrecto y aprobaciones simultáneas. |
| Facturas ya pagadas | Un segundo intento rechazado o cancelado no deshace el pago confirmado de la factura. | Tres casos unitarios. |
| Exportación | CSV y métricas XLSX neutralizan texto interpretable como fórmulas, conservando los valores numéricos. | Regresión de exportación CSV y pruebas financieras existentes. |
| Expo | Adaptación verificada por versión y hash de `query-string` al decodificador ESM corregido; actualizaciones compatibles del SDK 57. | Cuatro pruebas de URLs/Unicode/codificación inválida, comprobación de dependencias y exportación web/Android/iOS aprobadas. No equivale a una prueba en dispositivos. |
| Proceso financiero | Se preparó inicio opcional, contexto por organización, parada y reporte de fallos. | Pruebas de ciclo de vida. `RUN_FINANCE_WORKER` permanece desactivado por defecto. |
| Cobertura automática | Nuevo trabajo de integraciones con pagos ficticios y validación de Expo. Pruebas de autenticación/dashboard con cuentas creadas en la base temporal. | 200 casos únicos de integración aprobados en 26 suites: 22 suites de la ejecución ampliada, dos suites afectadas revalidadas y dos grupos separados de pagos desactivados/RLS. Repetir CI sobre el candidato publicado. |

Lint y build del servidor aprobados. La ejecución local tuvo 929 unitarias aprobadas y una bloqueada por permisos de enlaces de Windows. En [GitHub/Linux](https://github.com/bandres-ops/ops-portfolio/actions/runs/45924653500/job/140263063161) aprobaron **930 unitarias en 182 suites**, incluida esa prueba. Las 33 pruebas específicas de las correcciones y las cuatro de Expo también aprobaron. Esto no elimina el requisito de CI completo sobre la revisión final.

La combinación de fases también pasó lint y build de API y panel. En el panel aprobaron 473 casos (466 en la suite completa y siete revalidados después de restaurar fixtures locales que ya existen en el repositorio). En API aprobaron 972; seis quedaron bloqueados por permisos del entorno local: cinco conexiones de loopback (`EACCES`) y un enlace simbólico (`EPERM`). No se quitaron ni marcaron como aprobadas esas pruebas. Los cinco PR originales de fases tienen sus 21 controles de GitHub aprobados sobre sus respectivos commits; la validación conjunta nueva sigue pendiente.

La configuración de navegador descubre diez pruebas en tres proyectos aislados. La ejecución local quedó bloqueada al iniciar Edge. La primera ejecución ampliada en CI detectó selectores ambiguos, un aviso de términos sin aceptar en una cuenta ficticia y organizaciones ficticias persistentes entre suites. Se corrigieron esos casos; el resultado obligatorio es la ejecución de CI de la revisión final del PR #22, no una aprobación inferida de la configuración. Las suites de QR históricos requieren además su fixture original, que no se sustituye por los datos sintéticos de estas integraciones.

## Gates pendientes

| Gate | Estado / acción necesaria |
|---|---|
| CI del candidato | GitHub no inicia los nuevos trabajos: la anotación indica pagos recientes de la cuenta fallidos o límite de gasto insuficiente. Resolver ese bloqueo y ejecutar lint, builds, unitarias, integraciones y navegador del SHA integrado antes de aprobar su publicación. No desactivar controles ni marcar resultados ficticios. |
| Infraestructura | Evaluar capacidad, disponibilidad y conectividad Redis de la instancia Render gratuita. El chequeo de salud puntual exitoso no demuestra disponibilidad sostenida. No se cambió el plan ni se asumieron costos. |
| Proceso financiero en producción | Verificar si existe otro ejecutor externo y aprobar una única estrategia de ejecución antes de activar reconciliación. Su activación puede actualizar estados financieros existentes; esta evaluación no la habilita. |
| Dependencias | Expo pasó de ocho a tres avisos moderados, sin avisos altos/críticos. Persisten avisos moderados/bajos en otros módulos. No aplicar degradaciones ni cambios mayores automáticos para ocultarlos. |
| Pago sandbox real | Aportar recorrido completo con proveedor sandbox: pendiente, aprobado, webhook, duplicado y reembolso. Los mocks no acreditan este gate. |
| Carga y dispositivos | Ejecutar carga con umbrales explícitos y validar los clientes nativos en dispositivos. |
| QR históricos | Conservar y ejecutar el fixture original pre-migración en su entorno aislado. No inventar equivalencia con QR emitidos ni regenerarlos para probar. |
| Docker | Conservar un smoke verificable del SHA candidato con salud y usuario no-root. |

## Backup y restauración

La ejecución histórica [41512723995](https://github.com/bandres-ops/ops-portfolio/actions/runs/41512723995) sí restauró y verificó un backup en PostgreSQL efímero (`RESTORE_OK`). Esto corrige el documento anterior, que la marcaba pendiente. El tiempo de la operación de restauración registrado fue aproximadamente un segundo; no demuestra por sí solo el RTO de recuperación de todo el servicio.

El backup histórico `identifikte-backup-2026-11-02T19-41-58Z-41512331060-1.dump` tuvo SHA-256 `ff4746cad04c18f70c8d0fa9604bba1b1f9afbb396367cf914952d35e35cee43`. Mantener backups programados, verificación y alertas. No restaurar sobre producción para completar estos controles.

## Decisión

Mantener **NO-GO para declarar preparación comercial completa** hasta completar los gates del candidato y las decisiones operativas pendientes. La integración conserva los cambios de cada bloque y la fase 5 ya presente en la base. Los conflictos resueltos se limitaron a combinar reglas de lint y conservar la fachada financiera junto con la protección de exportaciones; las rutas, contratos HTTP y claves de idempotencia se mantienen.
