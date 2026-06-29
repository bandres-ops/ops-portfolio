# IdentifiKte - Beta Readiness Report (T-14 Días)

Como CTO, mi enfoque en estos últimos 14 días no está en escribir código perfecto o escalar a infinito, sino en **supervivencia operativa**. Un evento en vivo no perdona; los problemas técnicos se traducen instantáneamente en filas de gente enojada en la puerta. 

Basado en el estado actual de IdentifiKte, este es nuestro panorama de riesgo y el plan de mitigación.

---

## 1. ¿Qué podría romper un evento real? (Cisnes Negros)

*   **Sin Internet en la Puerta (El asesino de eventos):** Si el recinto tiene paredes gruesas, un sótano, o hay 5,000 personas saturando la antena 4G local, los escáneres (staff) se quedarán sin conexión a nuestra API. La cola se detendrá al 100%.
*   **Webhooks de MercadoPago Demorados:** Es común que MercadoPago sufra delays de 5 a 15 minutos entregando webhooks los fines de semana. Si alguien compra su entrada en la puerta haciendo la fila, y el webhook tarda 10 minutos, bloqueará la puerta esperando su código QR.
*   **Rate Limits del Proveedor de Email (Sendgrid/Resend):** Si compran 500 personas de golpe (ej. se agotaron las anticipadas), el proveedor de email podría clasificar nuestros correos como Spam o bloquear temporalmente la cuenta por *rate limits*, dejando a los asistentes sin QR.
*   **Escalado de Pánico (Local Storage):** Si la API se satura y decides encender una 2ª réplica (Docker) el mismo día del evento, las imágenes (logos) fallarán intermitentemente con 404 porque el almacenamiento de uploads es de disco duro local, no en la nube (S3).

## 2. ¿Qué debería monitorearse estrictamente?

El día del evento, tu dashboard de ingeniería debe estar reducido a 4 métricas críticas:
*   **Backlog de la Cola de Correos (`email_jobs`):** ¿Hay correos en estado `pending` o `failed` acumulándose? Si la métrica sube, la gente no está recibiendo su ticket.
*   **Tasa de Errores en Sentry (Alertas Slack/Discord):** Específicamente errores en la ruta `/api/events/:slug/scanner/scan`. Si el escáner falla con 500, hay pánico en la puerta.
*   **Latencia del Webhook de MercadoPago:** Medir el tiempo entre `created_at` del pago y la llegada real del webhook.
*   **Conexiones Libres de PostgreSQL:** Si el pool se llena, la API dejará de responder (Timeouts).

## 3. ¿Qué haría el Soporte Técnico en vivo (Staff T2)?

El personal de soporte *no* está ahí para programar, sino para resolver "incendios" humanos. Necesitan capacitación rápida sobre:
*   **Búsqueda Manual (Teléfonos Muertos):** Si a un asistente se le apagó el celular o no le abre el mail, el soporte debe buscarlo velozmente por Nombre o DNI en el panel de Admin y darle check-in manual.
*   **Forzar Pagos Pagados ("Trust me, I paid"):** Si el asistente muestra el comprobante de MercadoPago en su app bancaria pero nuestro backend dice `pending` (por retraso del webhook), el soporte debe tener permisos para marcar la inscripción como `paid` manualmente.
*   **Reenvío de QRs:** Botón de un solo clic para reenviar el mail del QR a correos alternativos si alguien tipeó mal su email (ej. `@gamil.com`).
*   **Reseteo Rápido de Contraseñas:** Los voluntarios de puerta (checkers) siempre olvidan su contraseña 5 minutos antes de abrir.

## 4. ¿Qué debería probar el Organizador hoy mismo?

*   **El Test de Pantalla Rota / Brillo Bajo:** Escanear códigos QR reales desde celulares con el brillo al mínimo, en modo oscuro, y con astillas en la pantalla.
*   **Simulación de Compra en Puerta:** Comprar un ticket y medir con cronómetro cuánto tarda exactamente en llegar el email con el QR.
*   **El Test del Sótano:** Enviar a alguien al punto físico más aislado del recinto y probar si el escáner (celular) logra enviar la validación a nuestra API.

## 5. Checklist: T-60 Minutos (Antes de Abrir Puertas)

*   [ ] **Baterías Externas (Powerbanks):** Aseguradas para cada voluntario/teléfono en la puerta. (La cámara gasta mucha batería).
*   [ ] **Internet de Respaldo:** Proveer al menos 1 router 4G/5G exclusivo para los escáneres (nunca usar el Wi-Fi público del evento).
*   [ ] **Verificación de Cupos (Overselling):** Validar que la capacidad máxima del evento (`capacity`) en el panel esté configurada correctamente para evitar vender de más en la puerta.
*   [ ] **Sesiones Vivas:** Obligar a todos los *checkers* a hacer Log-Out y Log-In 1 hora antes, para evitar que sus JWT/Cookies expiren a mitad de la validación.
*   [ ] **Cuentas de Respaldo:** Crear al menos 2 cuentas de `checker` de emergencia por si un teléfono necesita ser reemplazado rápidamente.
