# Staging reproducible de IdentifiKte

Staging es un entorno independiente de desarrollo, test y producción. Esta guía no crea recursos remotos ni toca datos reales: los valores `.env.staging.example` son placeholders y deben reemplazarse por secretos de staging.

## Componentes

- API desplegable como servicio separado, con `APP_ENV=staging` y `NODE_ENV=production`.
- PostgreSQL dedicado, vacío y con nombre/host identificable como staging.
- Redis TCP dedicado; usar `rediss://` cuando el proveedor ofrezca TLS.
- Admin, attendee web y staff mobile compilados con `--mode staging` y URLs de staging.
- Mercado Pago sandbox/test, Firebase staging, bucket R2 staging y email sink/allowlist.

## Variables y aislamiento

La matriz completa está en [environment-variables.md](./environment-variables.md). Copiar los ejemplos al proveedor de cada servicio, nunca commitear los archivos `.env.staging` reales.

La API rechaza en staging Redis ausente cuando está habilitado, CORS ausente, tokens Mercado Pago productivos y el worker de email habilitado sin proveedor. Los builds de frontend staging exigen `VITE_APP_ENV=staging`, una API HTTPS y no aceptan localhost ni la API productiva.

## Secuencia de despliegue

1. Crear DB y Redis dedicados, sin restaurar datos productivos.
2. Configurar las variables del ejemplo en el servicio API.
3. Ejecutar `npm ci`, `npm run db:migrate:validate` y `npm run db:staging:validate`.
4. Ejecutar `npm run db:migrate`; el runner usa un advisory lock PostgreSQL para evitar carreras entre instancias.
5. Iniciar con `node src/index.js` (o `npm start`, que migra antes de iniciar).
6. Verificar `/health` para liveness y `/health/ready` para DB + Redis.
7. Compilar cada cliente con `npm run build:staging` y publicar en su host de staging.

En Render, crear un Web Service separado para staging con Root Directory `06_IdentifiKte/identifikte-events-api`, Build Command `npm ci` y Start Command `npm start`. Configurar el health check como `/health/live` y mantener las variables de staging exclusivamente en ese servicio.

## Reset controlado

`npm run staging:reset` es destructivo y solo funciona con `APP_ENV=staging`, `STAGING_RESET_CONFIRM=YES_STAGING_RESET` y una `DATABASE_URL` cuyo host o nombre incluya `staging`. Recrea el schema y vuelve a aplicar migraciones. No usar sobre una base compartida.

## Integraciones seguras

Usar únicamente credenciales sandbox/test y recursos con nombres staging. Mercado Pago debe usar tokens `TEST-`; Firebase debe ser un proyecto/app separado; R2 debe tener bucket separado; email debe apuntar a un sink o allowlist. Si alguno no tiene sandbox configurado, dejarlo deshabilitado y documentar la prueba manual antes de habilitarlo.

## Pendientes externos antes de Fase 4

Crear los recursos remotos, cargar secretos, configurar DNS/TLS, desplegar los tres clientes, registrar webhook sandbox, crear Firebase staging, probar R2/email y ejecutar la suite Integration + E2E contra URLs reales. Este repositorio deja el proceso automatizado y protegido, pero no inventa credenciales ni declara esos recursos como creados.
