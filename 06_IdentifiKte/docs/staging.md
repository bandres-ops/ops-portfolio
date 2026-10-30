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

## Aislamiento de la API en los tres clientes (F05)

Aplica a `identifikte-admin`, `identifikte-attendee-web` e
`identifikte-admin/staff-mobile`. Los tres scripts `build:staging` ejecutan
`vite build --mode staging`. Sus configs llaman al mismo validador de
`shared/stagingApiConfig.cjs`, antes de compilar los assets.

La configuración efectiva se obtiene con `loadEnv(mode, process.cwd(), '')`.
La precedencia de Vite, de menor a mayor, es `.env`, `.env.local`,
`.env.staging`, `.env.staging.local`, variables del proceso/CI. Los archivos
`.env.staging.example` son plantillas y no se cargan automáticamente. Un valor
vacío en el proceso también tiene precedencia y hace fallar staging.

| Fuente | Comportamiento |
| --- | --- |
| `VITE_APP_ENV` | Debe ser exactamente `staging` para ese modo. También activa la protección si se invoca el modo Vite por defecto. |
| `VITE_API_URL` | Obligatoria y explícita en staging; URL HTTPS absoluta con dominio remoto, sin credenciales, query, fragmento, espacios ni IP literal. |
| Panel y Staff: `src/services/apiBaseUrl.js` | Producción conserva el fallback `https://api.identifikte.app`; desarrollo conserva localhost. Staging falla antes de poder utilizar el fallback. HTTP y Socket.IO usan esa misma base. |
| Attendee Web: `src/services/api.js` y `MagicLogin.jsx` | Consumen `VITE_API_URL`; el fallback localhost se conserva fuera de staging. |
| `.github/workflows/staging-validation.yml` | Matriz de los tres clientes; usa `api-staging.identifikte.example` y ejecuta pruebas positivas y negativas de builds reales. |
| `.github/workflows/ci.yml` | El build staging del panel usa la URL staging explícita y queda protegido por el mismo config. |
| `build-apk.yml` y `build-android-release.yml` | Producción usa `https://api.identifikte.app`; sigue admitida en modo producción. |
| Docker del panel | Copia el validador compartido junto con el módulo compartido existente en la etapa de build. No cambia el modo ni el fallback de producción. |

El registro compartido bloquea los hosts `api.identifikte.app`,
`api.identifikte.com` e `identifikte-events-api.onrender.com`, también con
mayúsculas, puerto, punto DNS final, hostname codificado o subdominios de esos
hosts. El alias Render está declarado en `identifikte-attendee/.env.example`;
la API `.com` aparece en perfiles y documentación y `.app` en runtime y releases.
Expo Attendee y Marketing no son uno de los tres builds Vite de este hallazgo.
`PUBLIC_API_URL`/`EXPO_PUBLIC_API_URL`/`PUBLIC_MARKETING_API_URL` no sobreescriben
`VITE_API_URL`. `VITE_SOCKET_URL` se declara en CI, pero los clientes de socket
actuales del panel y Staff utilizan `API_BASE_URL`.

No se consulta DNS ni se contacta a la API para validar. Un alias de producción
nuevo debe agregarse al registro: no se detectan CNAME externos no declarados,
redirecciones HTTP ni cambios de infraestructura durante la ejecución.

Desde `06_IdentifiKte`, con dependencias instaladas:

```sh
npm run test:staging-config
npm run test:staging-builds
```

La segunda prueba ejecuta los tres builds completos para staging válido y
producción (explícita y por defecto), y comprueba los rechazos negativos. En CI,
`IDENTIFIKTE_BUILD_TARGET` selecciona el cliente de cada entrada de la matriz.
Las pruebas de perfiles usan los `loadEnv` instalados por los tres clientes.
