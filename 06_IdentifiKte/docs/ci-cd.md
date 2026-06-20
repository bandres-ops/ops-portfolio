# CI/CD

## Flujo continuo

El repositorio usa GitHub Actions para validar ambas aplicaciones:

- `frontend`: instala dependencias en `identifikte-admin`, ejecuta `npm run lint` y `npm run build`.
- `backend`: instala dependencias en `identifikte-events-api`, ejecuta `npm run lint`, `npm test` y `npm run build`.

El job `backend` levanta PostgreSQL temporal en GitHub Actions para que los tests de integracion puedan correr en un entorno aislado.

## Bloqueo de merge

Para bloquear merges cuando fallen los tests, configurar una regla de proteccion en la rama principal y requerir los checks de GitHub Actions:

- `frontend`
- `backend`

Con esos checks requeridos, cualquier PR que falle en lint, tests o build quedara bloqueado hasta que se corrija.

## Preparacion para deploy

Se agrego el workflow manual [`deploy-prep.yml`](../.github/workflows/deploy-prep.yml) para preparar artefactos sin acoplarse a un proveedor de despliegue concreto.

- Se ejecuta con `workflow_dispatch`.
- Permite elegir `staging` o `production`.
- Instala dependencias y genera los builds de frontend y backend.
- Publica los artefactos listos para conectarlos mas adelante a un deploy real.

Cuando definamos el destino final, este workflow puede extenderse con pasos de despliegue, secretos por `environment` y aprobaciones manuales.
