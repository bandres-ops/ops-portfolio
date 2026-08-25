# Preparación para internacionalización futura

Estado actual: IdentifiKTe continúa operando en Argentina. Este documento no activa nuevos países, monedas, proveedores de pago ni traducciones.

## Resumen

| Área | Estado actual | Clasificación | Riesgo futuro |
|---|---|---|---|
| Moneda de organización | `organizations.currency` | CONFIGURABLE | Bajo/medio |
| Moneda de registration | `registrations_base.currency` | CONFIGURABLE | Bajo |
| Moneda Mercado Pago | `MERCADOPAGO_CURRENCY_ID`, default `ARS` | CORRECTO PARA ARGENTINA | Medio |
| Moneda cashless | Default `ARS` | CORRECTO PARA ARGENTINA | Medio |
| Timezone de evento | No existe propiedad propia | PROBLEMÁTICO ARQUITECTÓNICO | Alto |
| Timestamps DB | `TIMESTAMP` en varias tablas | CORRECTO HISTÓRICO / LIMITADO | Alto |
| Country organización/evento | No existe modelo explícito | PROBLEMÁTICO ARQUITECTÓNICO | Medio |
| Documento | `document_number`, UI dice DNI | CONFIGURABLE / ARGENTINA | Medio |
| Teléfono | Texto con máximo de longitud | CONFIGURABLE | Bajo |
| Idioma | Español y `es-AR` | CORRECTO PARA ARGENTINA | Medio |
| Proveedor de pago | Mercado Pago activo; Stripe stub | CORRECTO PARA ARGENTINA | Bajo |

## Hardcodes relevantes

### Correctos para Argentina

- `ARS` como default de Mercado Pago y de snapshots existentes.
- `es-AR` para reportes, fechas y formato de moneda actual.
- Placeholders `+54` en formularios argentinos.
- Etiquetas `DNI` en el formulario argentino.
- `America/Argentina/Buenos_Aires` como default futuro documentado para eventos argentinos.

### Configurables

- `organizations.currency` ya puede representar códigos ISO de tres letras.
- `registrations_base.currency` conserva la moneda del snapshot.
- Algunos payloads validan códigos de moneda de tres letras.
- El teléfono se almacena como texto y admite hasta 30 caracteres.
- `document_number` no está limitado técnicamente al formato DNI; la etiqueta sí es argentina.

### Problemáticos arquitectónicamente

- `events`/`events_base` no tienen `timezone`. Los formateos usan la timezone del dispositivo o `es-AR`.
- `events`/`events_base` no tienen `country`, por lo que no existe una fuente explícita por evento.
- Varias columnas históricas usan `TIMESTAMP` sin timezone; no se puede migrar masivamente sin conocer su semántica histórica.
- Hay formateos sin locale explícito, dependientes del navegador o servidor.
- Algunas pantallas usan `$` en lugar de recibir siempre la moneda asociada al importe.

## Moneda

La moneda ya existe en organización, registration, ledger, pagos internos,
cashless y Mercado Pago. Los valores históricos no deben convertirse ni
recalcularse. En el futuro cada importe debe viajar con su código ISO y las
comparaciones deben rechazar monedas incompatibles, no convertir silenciosamente.

## Timezone y fechas

Los timestamps nuevos deberían escribirse en UTC y la timezone del evento ser
una propiedad IANA independiente, por ejemplo `America/Argentina/Buenos_Aires`.
La futura implementación debe agregarla de forma aditiva, usarla al presentar
fechas del evento, conservar timestamps históricos y probar cambios de horario.

No se recomienda agregar ahora una columna aislada sin adaptar creación,
lectura, formateo y reglas temporales.

## Country

La futura implementación puede evaluar códigos ISO 3166-1 alpha-2:

```text
organization.country = AR
event.country = AR
```

El default argentino solo debe aplicarse cuando la historia confirme ese
contexto. No debe inferirse país desde teléfono o idioma.

## Documentos

El modelo futuro debería separar `document_type`, `document_number` y
`document_country`, manteniendo `document_number` para compatibilidad. No debe
ejecutarse limpieza heurística sobre `additional_data`.

## Teléfonos

El almacenamiento como texto evita el principal bloqueo arquitectónico. La
futura normalización debería usar E.164 y validar país por separado. No se debe
anteponer `+54` automáticamente a números históricos.

## Proveedores de pago

Mercado Pago continúa siendo el proveedor activo. `stripeAdapter.js` es un stub
deshabilitado y no representa una integración disponible. No se activó ni se
modificó ningún proveedor.

## Cambios realizados

Solo se agregó esta documentación. No se creó migración ni se modificaron
controladores, validaciones, pagos, precios o datos.

## Roadmap futuro

1. Inventariar y normalizar timestamps antes de introducir timezone de evento.
2. Agregar `event.timezone` y `country` de forma aditiva, con default argentino.
3. Centralizar formato de dinero y fechas usando currency y timezone del evento.
4. Introducir `document_type` y `document_country` sin eliminar `document_number`.
5. Normalizar teléfonos nuevos a E.164 sin reescribir históricos.
6. Reemplazar progresivamente strings `es-AR` por configuración regional.
7. Auditar Mercado Pago y requisitos fiscales antes de activar otro país.

## Confirmación de seguridad histórica

```text
Historical payments recalculated: NO
Existing events broken: NO
Existing registrations modified destructively: NO
Existing QR modified: NO
```
