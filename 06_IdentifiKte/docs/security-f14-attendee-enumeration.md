# F14 — Enumeración pública de cuentas de asistentes

## Superficie afectada

`GET /api/public/attendees/check-email` consultaba `attendees` y devolvía
`data.exists=true` para una cuenta existente y `false` para una inexistente. La
página pública ejecutaba esa consulta automáticamente después de escribir una
dirección y ocultaba el campo de contraseña sólo en el primer caso.

Las diferencias observables eran:

| Señal | Cuenta existente | Cuenta inexistente |
|---|---|---|
| Cuerpo HTTP | `exists: true` | `exists: false` |
| Formulario | Sin contraseña | Con contraseña requerida |
| Procesamiento | Lookup con fila | Lookup sin fila |

El código HTTP era `200` en ambos casos, pero el cuerpo, la interfaz resultante
y el camino de base de datos permitían enumerar cuentas.

## Corrección

- El endpoint de compatibilidad ya no consulta la base. Siempre responde `202`
  con el mismo cuerpo genérico y encabezados `Cache-Control: no-store` y
  `Pragma: no-cache`.
- La página pública dejó de llamar al endpoint y nunca muestra el campo de
  contraseña. El checkout tampoco cambia la validación según exista la cuenta.
- Esto coincide con el flujo real: la contraseña enviada por ese formulario no
  se persistía; el acceso legítimo a la cuenta se entrega mediante enlace
  mágico.
- `POST /api/attendee/auth/request-magic-link` conserva una respuesta pública
  idéntica. Sólo crea el token y encola instrucciones si la cuenta existe; una
  cuenta inexistente no genera email. Los fallos internos del trabajo asíncrono
  se registran con un código seguro después de enviar la respuesta genérica.

Al no existir lookup en el endpoint de compatibilidad, cuentas existentes,
inexistentes y solicitudes sin email recorren exactamente el mismo camino
síncrono. Los límites por IP/identidad siguen aplicándose por cantidad de
solicitudes, no por existencia de cuenta.
