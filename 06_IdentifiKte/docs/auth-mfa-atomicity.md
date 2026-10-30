# MFA: atomicidad de configuración y sesiones

## Alcance

F03 corrige activación/confirmación, desactivación, login TOTP y recuperación del
MFA administrativo. No requiere migraciones ni modifica las claves existentes.
Los cambios de empaquetado F01/F02 son independientes y se conservan.

## Fronteras transaccionales

| Flujo | Lecturas y escrituras que se confirman juntas |
|---|---|
| Setup | No persiste cambios: devuelve un secreto temporal y un JWT de setup. |
| Confirmación | Bloquea usuario activo, comprueba que MFA esté deshabilitado, guarda el secreto cifrado, reemplaza códigos obsoletos e inserta diez hashes de recuperación. |
| Desactivación | Bloquea usuario, valida contraseña y TOTP contra el estado bloqueado, deshabilita MFA, elimina el secreto y todos los códigos. |
| Login TOTP | Bloquea usuario, valida challenge y factor, actualiza last_login, crea la sesión durable y construye el usuario de respuesta. |
| Recuperación | Bloquea usuario, consume condicionalmente un código no usado, actualiza last_login y crea la sesión durable con el mismo cliente PostgreSQL. |

`db.withTransaction` hereda el contexto autenticado para configuración. Los
logins por challenge usan `db.withGlobalTransaction` con actor interno de
autenticación y razón explícita. Las consultas de permisos durante la
construcción de la respuesta reciben el mismo cliente transaccional.

No debe usarse `db.query('BEGIN')`: `db.query` abre y cierra una transacción por
llamada. `createLoginSession(client, user, req)` permite que MFA incluya la
inserción de refresh session sin abrir una transacción independiente. El login
ordinario conserva `loginSession(user, req)`, que crea su propia transacción.

## Concurrencia y validaciones

Todos los caminos que mutan MFA bloquean primero la fila de usuario y después
operan sobre sus códigos. Dos confirmaciones concurrentes no pueden reemplazar
mutuamente el secreto ni mezclar códigos; una se rechaza con MFA_ALREADY_ENABLED.
Dos recuperaciones con el mismo código sólo pueden crear una sesión.

Se conservan la firma, caducidad y vinculación del setup al usuario; el challenge
verifica HS256, issuer, audience y propósito MFA. Se conserva la validación TOTP
y su tolerancia existente. Desactivar continúa requiriendo contraseña y TOTP.
El secreto queda cifrado y los códigos sólo se guardan como hashes.

No se modifica la política de TTL, revocación de sesiones previas, replay de un
TOTP dentro de su ventana ni el almacenamiento criptográfico existente. El setup
sigue siendo temporal y sin estado persistido antes de confirmar.

## Publicación y servicios externos

Las respuestas con códigos de recuperación, cookies y tokens se construyen o
emiten después de confirmar la transacción. Un error previo o durante COMMIT
no publica esas credenciales. No se agregan envíos de correo, proveedores,
Redis ni otras escrituras externas a estos flujos: cifrado, hashing y firma
ocurren localmente, por lo que no hace falta una saga ni compensación externa.

No se agregan logs con factores o credenciales. La redacción de Pino cubre
campos MFA en cuerpos de request y nombres de secretos a nivel superior;
el código de error diagnóstico sigue disponible. La prueba unitaria de logs
usa valores sintéticos y verifica su ausencia en stdout.

## Pruebas

`tests/integration/mfaAtomicity.integration.test.js` usa PostgreSQL real y triggers
que lanzan fallos sintéticos, no una base simulada. Sus 24 casos comprueban:

- Setup sin cambios persistidos y confirmación exitosa con diez hashes.
- Fallo en la tercera inserción, restaurando el estado y códigos anteriores.
- Fallo al borrar un conjunto anterior, sin dejar el flag activado parcialmente.
- Fallo diferido hasta COMMIT al confirmar, sin devolver códigos.
- Dos confirmaciones concurrentes, conservando sólo el conjunto ganador.
- Setup expirado, de otro usuario o con factor incorrecto sin mutaciones.
- Desactivación exitosa y rollback si falla la eliminación de códigos.
- Contraseña o TOTP incorrectos sin cambios.
- Fallo al actualizar last_login o crear sesión después de consumir un código;
  el código vuelve a estar disponible y permite reintentar.
- Fallo diferido hasta COMMIT de recuperación, sin sesión ni cookie parcial.
- Fallo de sesión en login TOTP, sin alterar last_login.
- Dos recuperaciones concurrentes del mismo código: una sesión y un único uso.
- Login TOTP de staff con permisos resueltos en el cliente transaccional.
- TOTP, recuperación, challenge expirado, usuario inactivo o MFA deshabilitado rechazados.

Los triggers se crean exclusivamente en el destino local de pruebas validado por
las guardas existentes; se eliminan después de cada caso. El workflow crítico
de la raíz incluye ahora esta suite. `tests/setup.js` proporciona una clave
MFA sintética de pruebas y permite reemplazarla con TEST_MFA_ENCRYPTION_KEY.

Con PostgreSQL local desechable, desde identifikte-events-api:

```bash
NODE_ENV=test \
DATABASE_URL=postgresql://testuser:testpassword@127.0.0.1:5432/identifikte_ephemeral_f03_atomicity_test \
TEST_DATABASE_URL=postgresql://testuser:testpassword@127.0.0.1:5432/identifikte_ephemeral_f03_atomicity_test \
EMAIL_ENABLED=false PAYMENTS_ENABLED=false \
npx vitest run tests/integration/mfaAtomicity.integration.test.js --no-file-parallelism --maxWorkers=1

npm run test:unit
npm run lint
npm run build
```

El destino debe existir y ser desechable: el helper migra y limpia datos de test.
Las credenciales de ese ejemplo son sintéticas. No se usan servicios externos.

## Garantías y límites

Las escrituras agrupadas son atómicas cuando PostgreSQL confirma el resultado:
un fallo intermedio o un rechazo en COMMIT revierte el grupo completo. No se
compensa con nuevas transacciones ni se dejan conjuntos parciales conocidos.

Una desconexión durante COMMIT puede dejar al cliente sin saber si PostgreSQL lo
confirmó. Tampoco puede deshacerse un commit exitoso porque después se pierda la
respuesta HTTP. Los códigos de recuperación se entregan una sola vez; no se
persisten en claro ni se agrega recuperación idempotente de esa respuesta. Ante
una entrega perdida deben usarse el TOTP configurado, otros códigos disponibles
o el procedimiento de recuperación de cuenta correspondiente.

La prueba no certifica proveedores, failover de producción ni entrega HTTP en
condiciones de partición de red. No se ejecutó sobre datos productivos.
