# Auditoría frontend: ADVANCED_FORMS y FILE_UPLOADS

| Pantalla/componente | Feature | Entitlement actual | Gating frontend | Problema |
|---|---|---|---|---|
| `EventFormBuilderPage` carga/edita schema | Formularios básicos | Ninguno | Parcial | Standard puede editar antes de descubrir restricciones al guardar |
| `FieldEditorModal` selector `file` | `FILE_UPLOADS` | Backend `updateEventRegistrationFormSchema` | Sí | Selector bloqueado con badge PRO y UpgradeCard; no inserta campo |
| `FieldEditorModal` `ConditionalLogicEditor` | `ADVANCED_FORMS` | Backend detecta `field.logic` | Sí | Muestra UpgradeCard y no permite guardar lógica sin entitlement |
| `EventFormBuilderPage` múltiples secciones | `ADVANCED_FORMS` | Backend detecta `sections.length > 1` | Sí | CTA reemplazado por UpgradeCard; publicar se bloquea antes del request |
| `EventFormBuilderPage` rich text en secciones/campos | `ADVANCED_FORMS` | Backend detecta `richText` | Sí | Editor premium bloqueado; schema histórico se conserva |
| `PublicEventPage` `RegistrationField` tipo `file` | `FILE_UPLOADS` | Backend `POST /api/public/events/:slug/upload` | Sí | Evento público recibe booleano de entitlement; no muestra input funcional ni hace upload |
| `RegistrationDetailsModal` archivos históricos | Datos existentes | No aplica | Lectura | Debe continuar mostrando archivos existentes; no es configuración de feature |
| `ConfigurationPage` logo del evento | Upload de branding | No es `FILE_UPLOADS` | Fuera de este alcance | Es endpoint de logo, no campo de archivo de formulario |

## Capacidades confirmadas como `ADVANCED_FORMS`

| Capacidad | Backend soporta | UI existe | Requiere `ADVANCED_FORMS` |
|---|---|---|---|
| Múltiples secciones | Sí: `sections.length > 1` | Sí | Sí |
| Lógica condicional de campos | Sí: `field.logic` | Sí | Sí |
| Rich text / contenido avanzado | Sí: `field.richText` | Sí | Sí |

No se bloquean campos básicos, opciones simples, validaciones `min/max`, precios o límites cuando no están marcados por el backend como avanzados.
