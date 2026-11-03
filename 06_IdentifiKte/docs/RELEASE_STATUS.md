# IdentifiKte — Estado único de release

Este es el único documento autorizado para registrar la decisión de release de IdentifiKte. Los runbooks, manuales, documentos de arquitectura y políticas operativas siguen siendo documentación técnica; no constituyen evidencia de aprobación de una release.

## Identificación

| Campo | Valor |
|---|---|
| Fecha de evaluación | 2026-11-03 |
| Rama | `main` |
| SHA aprobado | `1552663b92bc4d49ac8732722f2a9f8416aa15e2` |
| SHA corto | `1552663b` |
| Commit | `fix(api): keep public upload lookup parameterized` |
| Decisión final | **NO-GO** |

El SHA fue verificado en GitHub. Una prueba sólo figura como aprobada cuando existe evidencia vinculable al SHA o evidencia operacional explícita e independiente, como un backup identificado por nombre y checksum.

## Gate de release

| Gate | Estado | Evidencia y alcance | Acción necesaria |
|---|---|---|---|
| CI crítico | **PASS declarado** | El equipo confirmó CI verde para `1552663b`. El estado combinado consultable del commit muestra despliegues Vercel exitosos. | Conservar el enlace de la ejecución completa de Actions como evidencia de la release. |
| Auditoría de dependencias | **PASS declarado** | El equipo confirmó la auditoría de dependencias verde. | Conservar el artefacto o enlace del workflow correspondiente al SHA. |
| Docker | **PENDIENTE** | El workflow `ci.yml` presente en `1552663b` no contiene `docker-smoke` y el script actual de smoke Docker no existe en ese SHA. Por lo tanto, el resultado Docker posterior no acredita este commit aprobado. | Ejecutar build sin caché de API y panel desde el contexto correcto; arrancar ambos contenedores; comprobar HTTP, `/health/ready`, usuario no-root y módulo compartido. Aprobar un SHA que contenga ese gate. |
| Backup | **PASS** | Backup `identifikte-backup-2026-11-02T19-41-58Z-41512331060-1.dump`: 1.438.789 bytes, 1.298 entradas, SHA-256 `ff4746cad04c18f70c8d0fa9604bba1b1f9afbb396367cf914952d35e35cee43`, estado `BACKUP_VALID`, almacenado en bucket privado R2. | Mantener ejecución programada y alerta de fallo. |
| Restauración | **PENDIENTE** | Existe workflow de restauración hacia PostgreSQL efímero, pero no se aportó una ejecución exitosa de restore para el backup anterior. | Ejecutar restauración aislada, verificar checksum, esquema y consultas mínimas; registrar duración para RTO. No restaurar sobre producción. |
| Pagos automatizados | **PASS limitado** | El CI cubre lógica de Mercado Pago, firma, idempotencia y webhooks mediante pruebas automatizadas. | Mantener estas pruebas como gate obligatorio. |
| Pago sandbox real | **PENDIENTE** | No existe evidencia de una compra sandbox completa con preferencia, pago aprobado y pendiente, webhook, QR, duplicado y refund. | Ejecutar el recorrido completo en sandbox y adjuntar IDs no secretos y resultados. |
| Prueba de carga | **PENDIENTE** | Existe configuración k6, pero no se aportó una ejecución aprobada para este SHA ni métricas de inscripción, login, scanner y webhook. | Ejecutar k6, registrar volumen, tasa de error, p95/p99 y límites aceptados. |

## Riesgos aceptados

Estos riesgos pueden aceptarse temporalmente para desarrollo o un piloto interno, pero no sustituyen los gates pendientes:

1. Repositorio privado sin protección efectiva de `main` si el plan de GitHub no permite aplicar la política deseada.
2. Producción en una única instancia de capacidad limitada, sin redundancia demostrada.
3. Advertencias de tamaño de bundles frontend; no bloquean compilación, pero afectan rendimiento inicial.
4. Deuda estructural en controladores y páginas grandes, con refactorización progresiva y no una reescritura total.
5. Alertas operativas externas y RPO/RTO todavía no demostrados con una restauración cronometrada.

No se aceptan como riesgo residual para una release comercial los siguientes puntos: Docker sin comprobación del SHA, restore no probado, pago sandbox incompleto y carga no medida.

## Decisión

**NO-GO para release comercial del SHA `1552663b`.**

El código puede continuar en desarrollo y pruebas controladas. La decisión cambia a **GO** únicamente cuando:

- el SHA candidato incluya y supere el smoke test Docker;
- la restauración efímera del backup termine correctamente;
- el flujo de pago sandbox real sea aprobado de extremo a extremo;
- la prueba de carga cumpla umbrales explícitos;
- CI y auditoría de dependencias permanezcan verdes en ese mismo SHA.

Al promover un nuevo candidato, se reemplazan en este archivo el SHA, las evidencias, los riesgos aceptados y la decisión. No se crean informes paralelos ni documentos de estado por fase.
