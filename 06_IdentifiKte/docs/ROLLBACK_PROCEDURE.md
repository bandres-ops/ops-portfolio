# Procedimiento de Rollback a Producción

**Rol:** Principal DevOps Engineer  
**Objetivo:** Revertir la infraestructura y el código de Producción a una versión estable anterior en **menos de 10 minutos** tras la detección de una falla crítica (RTO < 10m).

Este documento establece el procedimiento estándar para ejecutar un Rollback de emergencia de forma segura, garantizando la consistencia entre el código de la API (Docker) y el esquema de la Base de Datos (PostgreSQL).

> HISTÓRICO: este procedimiento está basado en VPS/SSH/Compose retirados. No ejecutar sus comandos contra producción. El rollback actual debe hacerse mediante Render y las políticas de recuperación de Neon/R2; consultar `docs/deployment.md` y `docs/backups-and-restore.md`.

---

## 🏗️ 1. Estrategia de Versionado (Requisitos Previos)

Para que el Rollback en 10 minutos sea posible, IdentifiKte utiliza una estrategia estricta de etiquetado (Tagging) e Inmutabilidad de Imágenes:
*   **Imágenes Inmutables:** Nunca se debe hacer deploy usando la etiqueta `latest` en producción. En su lugar, GitHub Actions construye imágenes con el Commit SHA o Tag de Release (ej. `identifikte/api:v1.2.3` o `identifikte/api:a1b2c3d`).
*   **GitHub Releases:** Cada paso a producción debe corresponder a un *Release* oficial en GitHub (ej. `v1.2.4`).
*   **Archivos Compose Versionados:** El archivo `docker-compose.prod.yml` debe referenciar explícitamente el Tag de la versión (o recibirlo por variable de entorno `IMAGE_TAG`).

---

## 🔄 2. Procedimiento de Rollback Técnico (Paso a Paso)

### Paso A: Detener el Daño Inmediato (T=0:00)
Si la versión actual (`v1.2.4`) está rompiendo el sistema, detenga los contenedores de la API inmediatamente para evitar corrupción de datos adicional:
```bash
cd /opt/identifikte
docker-compose -f docker-compose.prod.yml stop api
```

### Paso B: Revertir la Base de Datos (Migraciones) (T=0:02)
Si el Release `v1.2.4` incluyó una migración de base de datos (Ej. `0024_add_feature_column`), **debes revertir la migración ANTES de cambiar la imagen de Docker**.
La imagen antigua (`v1.2.3`) no sabrá cómo manejar el esquema nuevo, lo que causará errores fatales.

1. Identificar la última migración aplicada:
   ```bash
   # Dentro del contenedor actual, verifica el estado
   docker-compose -f docker-compose.prod.yml run --rm api npm run db:status
   ```
2. Ejecutar el script `down.sql` de la migración problemática (Rollback DB):
   ```bash
   # Ejecuta el down para volver la DB a su estado compatible con v1.2.3
   docker-compose -f docker-compose.prod.yml run --rm api npm run db:rollback
   ```

*Atención:* Si la migración era destructiva (Ej. borró una columna) y no tenía un `down.sql` seguro, el Rollback de DB requerirá la inyección del backup nocturno (Ver *Disaster Recovery*). Las migraciones destructivas siempre deben evitarse.

### Paso C: Revertir el Código (Git y Docker Compose) (T=0:05)
Ahora que la DB está lista, debemos decirle a Docker que levante el código antiguo.

1. **Revertir vía Git (Si usas Git Pull para despliegues):**
   ```bash
   git fetch --tags
   git checkout tags/v1.2.3
   ```
2. **Reconfigurar `IMAGE_TAG` (Si usas GitHub Actions + Registry):**
   Asegúrate de que tu `.env` o tu export apunte a la versión anterior:
   ```bash
   export IMAGE_TAG=v1.2.3
   ```

### Paso D: Re-Desplegar la Versión Anterior (T=0:07)
Levanta la infraestructura apuntando a la imagen previa. Como la imagen `v1.2.3` ya existe en el Docker Registry o en caché, **no se compilará nada**, la descarga tomará segundos.

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Paso E: Verificación (T=0:08)
Verifica que la API haya arrancado correctamente sin crash loops:
```bash
docker-compose -f docker-compose.prod.yml logs --tail=50 -f api
```

El sistema ha vuelto a la normalidad.

---

## ⚙️ 3. Rollback Automatizado (Vía GitHub Actions)

Si la empresa cuenta con CI/CD robusto, el procedimiento manual anterior se reemplaza por el siguiente flujo de "One-Click Rollback":

1. Entrar a GitHub → **Actions**.
2. Buscar el Workflow llamado **"Production Deploy"**.
3. Clic en **"Run workflow"**.
4. En el menú desplegable, seleccione el *Branch* o escriba el *Tag* exacto de la versión anterior (Ej. `v1.2.3`).
5. El Pipeline se encargará automáticamente de inyectar el código y reiniciar el orquestador.
   *(Nota: El Rollback automático de Base de Datos es altamente peligroso. El Pipeline no debe ejecutar `db:rollback` automáticamente; esto siempre debe requerir validación humana).*

---

## 🚦 4. Reglas de Oro de DevOps para Evitar Fallos de Rollback

1.  **Migraciones Hacia Atrás (Backwards Compatibility):** NUNCA renombrar o eliminar columnas que la versión actual esté usando. Primero agregar la columna, desplegar código que escriba en ambas, luego desplegar código que solo lea de la nueva, y recién en el siguiente sprint borrar la vieja. Esto garantiza que un Rollback (volver al código viejo) no crashee por falta de columnas.
2.  **Etiquetas Semánticas:** Las versiones deben seguir SemVer (`MAJOR.MINOR.PATCH`). Un Rollback dentro del mismo `MINOR` (ej. `v1.2.4` a `v1.2.3`) suele ser trivial. Un Rollback de `MAJOR` (ej. `v2.0` a `v1.9`) suele requerir extrema cautela con la Base de Datos.
3.  **Fast Feedback (Sanity Check):** El CI/CD debe incluir un Healthcheck de la API luego del despliegue. Si el Healthcheck falla por 1 minuto seguido, el pipeline debe cancelar el despliegue y revertir a la imagen anterior automáticamente (Blue/Green Deployment).
