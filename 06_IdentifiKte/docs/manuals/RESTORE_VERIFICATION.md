# Guía de Verificación de Restauración (Sanity Check)

Después de ejecutar los scripts de restauración (`restore.sh` o `restore.ps1`), es **estrictamente obligatorio** realizar las siguientes validaciones manuales antes de declarar la plataforma operativa y redirigir el tráfico público.

## 1. Validación de Errores Críticos (Logs)

El primer paso es asegurar que la restauración no emitió errores fatales (Exit Code > 1).
1. Abre el archivo `restore_progress.log` generado en el mismo directorio del script.
2. Ignora las alertas menores que contengan:
   * `already exists` (Normal al recrear esquemas base).
   * `does not exist` (Normal al intentar borrar roles o esquemas que no existían).
3. **Busca errores FATALES:**
   ```bash
   grep "FATAL" restore_progress.log
   grep "ERROR" restore_progress.log
   ```
   Si la base de datos reporta falta de espacio o incompatibilidad de versión de PostgreSQL, el restore ha fallado.

## 2. Validación de Base de Datos (Conexión Directa)

Ingresa al contenedor o servidor y ejecuta una validación rápida de volumen de datos.

```bash
docker exec -it identifikte-db-1 psql -U postgres -d identifikte
```
Una vez dentro de `psql`, verifica las tablas principales:
```sql
-- ¿Están los usuarios? Debería devolver un número mayor a 0
SELECT count(*) FROM users;

-- ¿Se restauraron los eventos?
SELECT count(*) FROM events;

-- ¿Las migraciones están registradas?
SELECT count(*) FROM pgmigrations;
```
*Si todos los conteos devuelven `0`, la base de datos se recreó pero los datos no se insertaron.*

## 3. Validación de Capa de Aplicación (API)

Asegúrate de que la API de Node.js pueda comunicarse con la base de datos restaurada.

1. Lanza el comando de estatus de base de datos de la API:
   ```bash
   docker-compose -f docker-compose.prod.yml run --rm api npm run db:status
   ```
   *Debe imprimir que todas las migraciones están "up".*
2. **Health Check HTTP:**
   ```bash
   curl -I https://api.identifikte.com/api/public/health
   ```
   *Debe devolver un código `200 OK`.*

## 4. Validación de Integridad Referencial (UX Testing)

Ingresa a la plataforma usando tu cuenta de *SuperAdmin* o *Owner*:
1. **Login:** Verifica que la contraseña original siga funcionando (confirma que las llaves hash y el `JWT_SECRET` siguen emparejados).
2. **Dashboard:** Revisa que el conteo de ventas coincida con lo que se tenía antes de la caída (hasta el punto en que se tomó el backup).
3. **Escáner:** Genera un ticket de prueba y escanéalo. Si se procesa correctamente, las actualizaciones transaccionales funcionan.

## 5. Apertura de Tráfico (Go-Live)

Si todos los pasos anteriores son correctos, el sistema está íntegro.
* Habilita las IPs externas o desactiva la pantalla de mantenimiento (Cloudflare).
* Informa a los clientes (Organizadores) la ventana de pérdida de datos esperada (Data Loss), correspondiente a la diferencia entre el momento de la caída y la hora exacta en que se generó el backup restaurado.
