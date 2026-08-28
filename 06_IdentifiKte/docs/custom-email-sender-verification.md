# Custom Email Sender — Verification Specification

## Alcance comercial

`CUSTOM_EMAIL_SENDER` es una capacidad Enterprise. Standard y Pro siempre usan
el remitente transaccional de IdentifiKTe. Un downgrade conserva la
configuración, pero deja de usarla; una reactivación puede reutilizarla si
Resend continúa reportando el dominio como verificado.

## Verificación

El único flujo soportado para remitentes personalizados usa Resend:

```text
Enterprise → agregar dominio → Resend crea el dominio → DNS del cliente
→ verificar en Resend → dominio VERIFIED → usar From bajo ese dominio
```

El backend crea/consulta el dominio mediante la API de Resend y conserva solo
metadata segura del proveedor (id, estado y registros DNS). El frontend no
puede establecer `verified=true`. La verificación se refresca contra Resend
antes de usar el remitente personalizado.

No se aceptan URLs, dominios malformados, CR/LF ni una dirección fuera del
dominio verificado. Los estados locales `PENDING`, `FAILED` o `DISABLED` nunca
autorizan un `From` personalizado.

## Resolución y fallback

El transporte usa el remitente personalizado únicamente cuando coinciden:

- entitlement `CUSTOM_EMAIL_SENDER` activo;
- organización no suspendida según la política de correo;
- sender habilitado y email válido;
- dominio exacto verificado por Resend;
- configuración global de Resend disponible en el servidor.

En cualquier otro caso se utiliza el `From` oficial de IdentifiKTe. Un
`Reply-To` válido se resuelve por separado y no prueba ni sustituye la
verificación del `From`. Los emails de seguridad (reset, recuperación y
verificación de acceso) fuerzan el remitente de sistema.

Automations, confirmaciones de registro, pagos y reportes post-evento usan el
mismo transporte/resolver; ningún caller puede imponer un `From` arbitrario.

## Seguridad y aislamiento

Las API keys de Resend son secretos de servidor y no se guardan en la
configuración de la organización ni se envían al frontend. Los errores del
proveedor se redaccionan antes de llegar al usuario. La configuración y las
mutaciones están protegidas por tenant context, RBAC de organización y el
entitlement canónico.

La eliminación o deshabilitación del dominio/sender provoca fallback seguro.
La pérdida posterior de verificación también provoca fallback inmediato.
No se afirma entregabilidad garantizada ni se exponen secretos, hosts o
respuestas crudas del proveedor.
