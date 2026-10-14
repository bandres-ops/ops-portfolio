# Guía de despliegue

## Producción

La aplicación productiva se despliega mediante Render. La configuración exacta
de servicios, comandos, variables, health check y escalado vive en el dashboard
de Render y no está versionada en este repositorio (`render.yaml` no existe).

La topología externa esperada es:

```text
Cloudflare -> Render -> Neon PostgreSQL
                    -> Upstash Redis
                    -> Resend
                    -> Cloudflare R2
                    -> Mercado Pago
```

No ejecutar comandos Docker Compose ni SSH de VPS para producción. El antiguo
workflow VPS fue retirado porque dependía de `docker-compose.prod.yml`, archivo
que no existe y no forma parte del deployment actual. La evidencia y los
límites de lo que puede confirmarse desde el repositorio están en
[`INFRASTRUCTURE_REAL.md`](./INFRASTRUCTURE_REAL.md).

## Desarrollo local

`docker-compose.yml` y `docker-compose.override.yml` sirven para desarrollo
local. Proporcionan la API, el frontend admin y un Redis local. PostgreSQL debe
ser una instancia local o de test separada; nunca Neon productivo.

```bash
docker compose up -d
```

También pueden ejecutarse los servicios directamente con Node/npm según las
instrucciones del README.

## Variables y secretos

Configurar secretos en Render, no en el repositorio. Las variables principales
son `DATABASE_URL` (Neon), `REDIS_URL` (Upstash), `RESEND_API_KEY`, las
variables `STORAGE_*` para R2, JWT y Mercado Pago. Consultar
`docs/environment-variables.md` y los `.env.example`; esos archivos no deben
contener valores productivos.

## Health checks

La API expone:

- `GET /health/live`: liveness del proceso.
- `GET /health/ready`: readiness y dependencias configuradas.
- `GET /health`: estado general.

El endpoint configurado en Render debe confirmarse en su dashboard.

## Servicios y worker de email en Render

El worker de email se ejecuta dentro del mismo proceso del Web Service.
No configurar `npm run start & npm run email:worker` en el Web Service: si la
migración falla, ese comando deja vivo al worker mientras la API ya terminó y
Render queda sin puerto HTTP detectable.

Configuración recomendada en el dashboard:

```text
Web Service
  Build Command: npm install
  Pre-Deploy Command: npm run db:migrate
  Start Command: npm run start

```

El repositorio contiene además comandos para `finance:worker` y retención.
No existe `render.yaml`, por lo que la separación efectiva de servicios y sus
variables debe confirmarse/configurarse en el dashboard de Render.

La migración es un paso explícito separado del arranque de la aplicación:
`npm run db:migrate` aplica cambios y `npm run start` solo inicia la API.
En bases existentes, antes de aprobar una migración se debe tomar backup,
ejecutar `npm run db:upgrade:preflight`, revisar historial y plan, y recién
entonces ejecutar migrate explícitamente. No ejecutar la cadena desde 0001
para reconciliar un historial desconocido. La migración histórica 0044 contiene
comportamiento destructivo: la cadena completa se permite solo en una DB nueva
y desechable bajo guard; no ejecutar 0044 ciegamente en una DB existente.
El worker embebido arranca desde `src/index.js` cuando el HTTP server escucha. Configurar
`RUN_EMAIL_WORKER=true` en Render; `RUN_EMAIL_WORKER=false` lo desactiva en
local. En tests se desactiva automaticamente.

## CI y backups

GitHub Actions ejecuta CI y workflows de backup/restore independientes. CI no
es el mecanismo de deploy. El backup `pg_dump` a R2 no depende del workflow de
deployment y el restore de prueba nunca debe apuntar a producción.

## Configuración no determinable desde el repositorio

No se puede confirmar aquí si Render tiene workers o cron separados, el número
de instancias, reglas de Cloudflare, lifecycle de R2, retención de Neon ni los
secrets remotos activos. Verificar esos puntos en sus respectivos dashboards.
