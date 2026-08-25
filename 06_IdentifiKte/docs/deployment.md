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

## Workers y cron

El repositorio contiene comandos para `email:worker`, `finance:worker` y
retención. No existe configuración versionada que permita confirmar si corren
como servicios/cron separados en Render o dentro de otro proceso. Esa decisión
debe verificarse en el dashboard de Render antes de operar o duplicar jobs.

## CI y backups

GitHub Actions ejecuta CI y workflows de backup/restore independientes. CI no
es el mecanismo de deploy. El backup `pg_dump` a R2 no depende del workflow de
deployment y el restore de prueba nunca debe apuntar a producción.

## Configuración no determinable desde el repositorio

No se puede confirmar aquí si Render tiene workers o cron separados, el número
de instancias, reglas de Cloudflare, lifecycle de R2, retención de Neon ni los
secrets remotos activos. Verificar esos puntos en sus respectivos dashboards.
