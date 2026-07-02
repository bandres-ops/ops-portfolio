# Smoke Test de Producción (Go-Live QA)

**Rol:** QA Lead  
**Objetivo:** Batería de pruebas de humo críticas (Sanity Check) a ejecutar inmediatamente después del despliegue en el entorno de Producción.
**Criterio de Aceptación:** Cualquier falla marcada como `BLOCKER` obliga a ejecutar el protocolo de Rollback inmediato.

**Leyenda de Estados (A rellenar por el tester):**
- `[PASS]` = Funciona según lo esperado.
- `[FAIL]` = Falla, pero hay un workaround o no es crítico para la venta principal.
- `[BLOCKER]` = Falla crítica. Impide la operación del negocio.

---

## 🏗️ 1. Infraestructura y Bases de Datos

| ID | Área | Descripción de la Prueba (Pasos) | Resultado Esperado | Estado |
|:---|:---|:---|:---|:---|
| INF-01 | **Health** | Ejecutar `curl -I https://api.identifikte.com/api/public/health` | HTTP 200 OK. Muestra estado saludable. | `[ ]` |
| INF-02 | **PostgreSQL** | Ejecutar script `db:status` en el contenedor API. | Muestra "All migrations are up". | `[ ]` |
| INF-03 | **Redis** | Iniciar sesión y forzar un límite de tasa (ej. 10 F5 rápidos en Login). | Retorna HTTP 429 Too Many Requests. | `[ ]` |
| INF-04 | **Storage** | Subir el logo de una organización en el panel Admin. | La imagen carga y devuelve una URL válida de R2/S3/Local. | `[ ]` |

## 🏢 2. Roles, Multiempresa y SuperAdmin

| ID | Área | Descripción de la Prueba (Pasos) | Resultado Esperado | Estado |
|:---|:---|:---|:---|:---|
| ROL-01 | **SuperAdmin** | Iniciar sesión con cuenta maestra en `/saas-panel`. | Acceso exitoso. Muestra lista de todas las organizaciones. | `[ ]` |
| ROL-02 | **Registro B2B** | SuperAdmin crea la Organización "Productora A" y asigna un email. | La organización se guarda y despacha email de invitación. | `[ ]` |
| ROL-03 | **Multiempresa** | SuperAdmin intenta ver tickets de la "Productora A" desde "Productora B". | Retorna HTTP 403 / 404 (Row-Level Security funcionando). | `[ ]` |
| ROL-04 | **Panel Admin** | El Dueño de Productora A (Owner) acepta invitación e inicia sesión. | Accede al dashboard. Solo ve sus datos, ventas y eventos. | `[ ]` |
| ROL-05 | **Staff** | Owner invita a "Guardia de Puerta" con rol Staff. Staff inicia sesión. | Staff accede, pero NO ve dinero ni puede crear eventos. | `[ ]` |

## 🎟️ 3. Core de Negocio (Venta de Entradas)

| ID | Área | Descripción de la Prueba (Pasos) | Resultado Esperado | Estado |
|:---|:---|:---|:---|:---|
| BIZ-01 | **Crear Evento** | Owner crea "Fiesta Beta", define 100 cupos y precio $10.000 ARS. | Evento publicado. URL pública generada correctamente. | `[ ]` |
| BIZ-02 | **Compra** | Cliente Final abre la URL pública y llena formulario de compra. | Redirección al checkout de MercadoPago correcta. | `[ ]` |
| BIZ-03 | **MercadoPago** | Cliente Final paga usando tarjeta de prueba (Test Card) de MP. | MP aprueba. Webhook de IdentifiKte intercepta y marca `Pagado`. | `[ ]` |
| BIZ-04 | **Email** | Validar bandeja de entrada del Cliente Final tras la compra. | Recibe email de Resend (No-Spam) con el ticket adjunto. | `[ ]` |
| BIZ-05 | **QR** | Abrir el archivo o enlace del ticket recibido. | El Código QR se renderiza nítido y contiene el JWT del ticket. | `[ ]` |

## 📲 4. Control de Acceso (Operación en Puerta)

| ID | Área | Descripción de la Prueba (Pasos) | Resultado Esperado | Estado |
|:---|:---|:---|:---|:---|
| ACC-01 | **Login Staff** | El "Guardia de Puerta" abre la App Móvil (PWA) de escaneo. | Interfaz de escaneo de cámara web se activa. | `[ ]` |
| ACC-02 | **Check-in OK** | El Guardia escanea el QR generado en la prueba BIZ-05. | PANTALLA VERDE: "Acceso Permitido". El ticket se marca `used`. | `[ ]` |
| ACC-03 | **Check-in Fraude**| El Guardia escanea el MISMO QR 5 segundos después. | PANTALLA ROJA: "Ticket ya utilizado". Acceso denegado. | `[ ]` |

---

## 📋 Veredicto del Release

*Si todas las pruebas marcadas están en `[PASS]`, el QA Lead firma el documento y el sistema se declara **OPERATIVO EN PRODUCCIÓN**.*
