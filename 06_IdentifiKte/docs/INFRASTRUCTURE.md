# IdentifiKte Infrastructure Documentation

## Arquitectura de Contenedores

La plataforma IdentifiKte está containerizada y lista para despliegue en entornos productivos mediante Docker y Docker Compose.

### Servicios
- **`api`**: Backend Node.js (Express). Utiliza un build multi-stage para generar una imagen ligera basada en Alpine. Expone el puerto 5000.
- **`admin`**: Frontend React/Vite. El código se transpila y se sirve utilizando un servidor ligero `nginx:alpine` para máxima performance de archivos estáticos. Expone el puerto 80.
- **`db`**: PostgreSQL 15. Base de datos relacional del sistema. Almacena su data de forma persistente en el volumen `pgdata`.
- **`redis`**: Instancia de Redis utilizada como store para limitación de peticiones (Rate Limiting) y sincronización del estado de WebSockets, permitiendo escalabilidad horizontal del backend.
- **`backup_cron`**: Contenedor utilitario (`node:22-alpine` con `postgresql-client`) que se ejecuta exclusivamente en el perfil de producción (`docker-compose.prod.yml`) para realizar respaldos automatizados de la base de datos diariamente a las 02:00 AM.

## Perfiles de Configuración

El proyecto cuenta con tres esquemas de Docker Compose, diseñados para inyectarse de forma complementaria:

### 1. Desarrollo (`docker-compose.yml` + `docker-compose.override.yml`)
Monta los volúmenes del código fuente directamente dentro de los contenedores (`/app/src`) para permitir *hot-reloading* de Node.js y Vite.
```bash
docker compose up -d
```

### 2. Producción (`docker-compose.yml` + `docker-compose.prod.yml`)
Bloquea los contenedores, remueve dependencias de desarrollo e inyecta políticas de retención de logs y reinicios automáticos (`restart: always`).
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## Configuración de Entornos (Environment Variables)
Los secretos nunca deben commitearse. Se han proporcionado archivos base:
- `.env.example` -> Plantilla para desarrollo local.
- `.env.staging` -> Variables para entorno de pruebas/staging.
- `.env.production` -> Variables para entorno productivo real.

Inyecta estas variables a nivel del servidor (o mediante Docker Secrets / AWS Secrets Manager).

## Health Checks y Observabilidad
Se ha integrado un sistema de salud para monitorear el estado del orquestador:
- **Liveness**: `GET /health/liveness` -> Confirma que la API de Node.js responde.
- **Readiness**: `GET /health/readiness` -> Confirma que Node.js puede conectarse a la Base de Datos y a Redis exitosamente.

Ambos endpoints son consumidos automáticamente por Docker Compose (ver atributo `healthcheck` en `docker-compose.yml`) para asegurar que un contenedor sea marcado como `healthy` antes de rotar tráfico en un despliegue sin cortes.

## Seguridad HTTP y Rendimiento
El backend integra:
- **Helmet**: Configura cabeceras seguras en todas las respuestas para mitigar ataques XSS, Clickjacking, MIME-sniffing y definir la política `cross-origin`.
- **Compression**: Habilita compresión GZIP en el servidor Node.js y NGINX, disminuyendo drásticamente los costos de ancho de banda y latencias en redes móviles para el equipo de Staff.
- **Rate Limiting**: Utiliza un bucket basado en Redis para evitar ataques DoS o fuerza bruta a los endpoints de login y la API general.

## Backups y Restauración
El sistema incluye un script automatizado `postgres-backup.js`.
- **Automatización**: En el stack productivo, se ejecuta diariamente a las 2 AM guardando copias físicas en el directorio montado `./backups`.
- **Restauración manual**: Si se requiere restaurar el sistema ante una falla crítica:
  ```bash
  # Listar backups
  docker compose exec api npm run db:backup:list
  
  # Restaurar (requiere confirmación)
  docker compose exec api npm run db:restore
  ```
