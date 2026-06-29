# Políticas de Resiliencia y Fallos (Chaos Testing)

Este documento detalla el comportamiento del sistema IdentifiKte frente a caídas catastróficas de los servicios externos de los que depende (PostgreSQL, Redis, MercadoPago, Socket.IO, SMTP).

La plataforma fue auditada mediante **Resilience Testing**, inyectando fallas deliberadamente en los flujos concurrentes y asegurando que las interrupciones no causen pérdida de datos, estados huérfanos ni "caídas en dominó" de la API.

## Matriz de Fallos y Comportamiento Esperado

### 1. Caída de Base de Datos (PostgreSQL)
*   **Problema Simulado:** Interrupción de la conexión de red (ej. `ECONNREFUSED` / Timeout) durante transacciones de escritura (Checkout) o consultas (Public Events).
*   **Comportamiento del Sistema:**
    *   La API abortará de inmediato devolviendo un error HTTP `500 Internal Server Error` con el código estándar de la aplicación.
    *   Si el error ocurrió durante una transacción, se ejecutará el comando `ROLLBACK` de manera segura, impidiendo inconsistencias.
    *   **Proceso Protegido:** El hilo principal de Node.js no sufrirá *crashes* y continuará atendiendo peticiones concurrentes una vez la DB se recupere.

### 2. Inaccesibilidad de Caché / Rate Limiting (Redis)
*   **Problema Simulado:** Falla al intentar resolver la lectura o escritura en el cliente de Redis.
*   **Comportamiento del Sistema:**
    *   Si se trata de Middlewares no críticos, la aplicación implementa "Graceful Degradation" (se salta el bloqueo pero permite que fluya la request).
    *   Si se trata de lógica core de Autenticación, fallará de forma limpia (HTTP `500`) pero tampoco matará el proceso.

### 3. Timeouts en Pasarela de Pagos (MercadoPago)
*   **Problema Simulado:** Interrupción (Timeout) durante la generación de la Preferencia de Checkout en `api.mercadopago.com`.
*   **Comportamiento del Sistema:**
    *   La inscripción en la base de datos se consolida en estado `pending` mediante el motor **UPSERT**.
    *   La API devuelve un error `502 Bad Gateway` al cliente.
    *   **Protección de Cupos:** Las inscripciones en estado `pending` están diseñadas para restar cupos temporalmente o bien permitir que si el usuario reintenta con el mismo correo, la API reemplace su entrada huérfana de forma idempotente, sin descontarle el doble de cupos al evento ni provocar colisiones de unicidad en BD.

### 4. Errores de Envío de Correos (SMTP / Resend)
*   **Problema Simulado:** Timeout masivo o rechazo de credenciales en el transporte SMTP (`nodemailer.sendMail`).
*   **Comportamiento del Sistema:**
    *   Se utiliza un gestor transaccional en background y cola. Si el proveedor rechaza la conexión, la tarea principal (ej. Escaneo, Password Reset) finaliza exitosamente (`200 OK`) ante el cliente final.
    *   La petición no se bloquea esperando a SMTP, y la tarea del correo queda delegada (fallida localmente o encolada para retry).

### 5. Pérdida de Socket.IO
*   **Problema Simulado:** El adaptador emisor (Redis Adapter) rechaza conexiones, o los sockets se desconectan inesperadamente arrojando excepciones en la capa de transporte.
*   **Comportamiento del Sistema:**
    *   Las validaciones principales que emiten métricas en vivo (`/scanner/scan`) interceptan pasivamente estas fallas.
    *   El usuario recibe el OK (`200 - Estado validado`) normalmente, solo sacrificando la latencia de actualización del panel web hasta su recuperación. No se pierden escaneos de puerta bajo ninguna circunstancia.

## Ejecución Local de las Simulaciones de Fallos
Todos estos comportamientos están respaldados por tests de integración que fuerzan las condiciones de error con Mocks globales en `vitest`.

Para correr los tests en tu máquina:
```bash
npm run test tests/integration/resilience.test.js
```
*Los tests no requieren apagar ningún contenedor Docker real, inyectan las fallas internamente en el contexto de memoria del API*.
