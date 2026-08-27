# Flujo de Onboarding B2B (Go-To-Market)

**Rol:** Product Manager  
**Objetivo:** Guiar a un nuevo Organizador de Eventos ("Cliente") desde el momento en que compra su suscripción hasta que escanea la primera entrada con éxito en la puerta del evento, minimizando la fricción y el tiempo de valor (Time-to-Value).

---

## FASE 1: Activación de la Cuenta

### 1. Compra del Plan
* **Acción:** El Cliente paga su suscripción mensual (Ej. vía transferencia, Stripe B2B, o Landing Page comercial).
* **Actor:** Cliente + Equipo Comercial de IdentifiKte.
* **Resultado:** El pago es confirmado y el cliente proporciona el nombre de su productora (ej. *Fiestas Sunrise*).

### 2. Creación de la Organización
* **Acción:** El dueño del SaaS (SuperAdmin) ingresa a IdentifiKte y da de alta la nueva Organización.
* **Actor:** SuperAdmin.
* **Resultado:** Se crea el *Tenant* aislado. El SuperAdmin añade el email del cliente como rol `Owner` de esa nueva organización. El sistema despacha automáticamente un correo de invitación.

### 3. Verificación de Correo (Primer Ingreso)
* **Acción:** El Cliente recibe un correo: *"Te han invitado a administrar Sunrise en IdentifiKte"*.
* **Actor:** Cliente (Owner).
* **Resultado:** El Cliente hace clic en el enlace, es dirigido al Panel de Administración SaaS, ingresa una contraseña segura y toma el control total de su espacio de trabajo.

---

## FASE 2: Configuración (Setup Técnico)

### 4. Configuración del Dominio (dominio personalizado)
* **Acción:** El Cliente decide dónde vivirán sus eventos. Puede usar la ruta por defecto (ej. `identifikte.com/sunrise`) o solicitar/configurar un dominio personalizado (ej. `tickets.sunrise.com`). Esto no implica que la experiencia completa de marca blanca esté activa.
* **Actor:** Cliente (Soporte opcional).
* **Resultado:** El cliente configura el CNAME en su proveedor de DNS apuntando a los servidores de IdentifiKte. La experiencia White Label Enterprise solo se activa después de verificar la propiedad del dominio; los hosts pendientes, revocados o desconocidos continúan usando la identidad y URL de IdentifiKte.

### 5. Configuración de Envíos (Resend)
* **Acción:** Para que los tickets lleguen a nombre de `ventas@sunrise.com` (y no de `no-reply@identifikte.com`), el cliente debe verificar su dominio.
* **Actor:** Cliente.
* **Resultado:** El cliente carga sus registros TXT/DKIM en su DNS. A partir de aquí, sus correos tienen máxima entregabilidad y branding propio, utilizando la integración aislada de Resend.

### 6. Configuración Financiera (MercadoPago)
* **Acción:** El Cliente debe conectar su cuenta bancaria/billetera para recibir el dinero de las ventas sin que pase por las manos del SaaS.
* **Actor:** Cliente.
* **Resultado:** Ingresa a la sección "Facturación / Pasarelas", pega sus credenciales de Producción (`Access Token` y `Public Key` de MercadoPago) y configura la URL del *Webhook*. Ahora su panel está habilitado para transaccionar.

---

## FASE 3: Operación del Negocio

### 7. Creación del Primer Evento
* **Acción:** El Cliente navega a "Eventos" y crea *"Sunset Party 2026"*.
* **Actor:** Cliente (Admin).
* **Resultado:** Sube el logo (se almacena en el Cloud Storage R2/S3 de forma transparente), define la fecha, capacidad máxima, ubicación geográfica para geofencing, y el valor del ticket. El evento queda en estado `Publicado`.

### 8. Alta del Equipo (Staff y Admins)
* **Acción:** El Cliente no trabajará solo el día del evento, necesita gente en la puerta para escanear.
* **Actor:** Cliente (Owner).
* **Resultado:** Entra a "Equipo" e invita a 3 personas con el rol `Staff` y a su socio con el rol `Admin`. Los invitados reciben sus accesos.

---

## FASE 4: El Momento de la Verdad (Time-to-Value)

### 9. La Primera Venta
* **Acción:** El Cliente publica el link del evento en sus historias de Instagram.
* **Actor:** Asistente (Comprador Final).
* **Resultado:** Un Asistente entra al link, selecciona 1 ticket, paga directamente vía MercadoPago. El webhook de IdentifiKte confirma el pago exitoso. El Asistente recibe al instante su Código QR infalsificable por correo. En el panel del Cliente, la barra de ventas suma +1.

### 10. El Primer Check-In (Control de Puerta)
* **Acción:** Llega el día del evento. El empleado de seguridad abre la App/PWA de IdentifiKte `staff-mobile` en su celular y se loguea.
* **Actor:** Staff.
* **Resultado:** 
    1. El celular reporta su ubicación (Si está fuera del perímetro Geofence, alerta al dueño).
    2. El Staff apunta la cámara al QR del Asistente.
    3. La pantalla se pone verde con un tick ✅: *"Acceso Permitido. Ticket #123"*.
    4. Si el Asistente le pasa la captura del QR a un amigo 5 minutos después, la pantalla del Staff se pone roja ❌: *"Ticket Duplicado/Ya Ingresado"*.

**🎉 ¡Onboarding Completo!** El cliente ha comprobado el valor real de la plataforma, cobró su dinero de forma segura, y operó su puerta sin fallos técnicos.
