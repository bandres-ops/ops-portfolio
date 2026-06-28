# Manual del Staff (Control de Accesos) 📱

La aplicación **Staff Mobile** está diseñada para el rigor del "Día 0" (El día del evento).

## 🚀 Inicio y Selección de Evento
1. Entra a la aplicación desde tu teléfono.
2. Ingresa con el correo y contraseña provistos por tu Organizador.
3. Se mostrará una lista de los eventos que están corriendo HOY. Toca el que te corresponde para unirte al "Lobby" del evento.

## 📷 Escaneo de QRs
Toca el botón flotante de Escáner. 
La aplicación verificará matemáticamente (firmas JWT) que el código QR es genuino y pertenece al evento.

### Colores de Respuesta:
- 🟢 **Verde (Aprobado):** El ticket es válido y el asistente acaba de ser marcado como "Ingresado".
- 🔴 **Rojo (Rechazado):** El ticket puede ser falso, de otro evento, o **YA FUE USADO** hace tiempo (Prevención de duplicación o reventa falsa).
- 🟡 **Amarillo (Offline):** El escaneo se aprobó localmente, pero como estás sin internet, se subirá al servidor más tarde.

## 📡 Tolerancia Offline (Modo Sin Conexión)
Estadios grandes pueden dejarte sin 4G. 
Si esto ocurre, **NO DEJES DE ESCANEAR**. La PWA está programada para cachear toda la llave del evento. 
Los escaneos se guardarán en tu teléfono de manera encriptada y, ni bien el teléfono detecte 1 barra de internet, enviará silenciosamente toda la cola al servidor central.

## 📍 Geofencing y Seguridad Opcional
Si tu organizador lo tiene encendido, la app te pedirá permisos de Ubicación GPS. Esto es para detectar en qué molinete o puerta estás parado (ej. "Puerta VIP Norte"), lo cual ayuda a segmentar estadísticas en tiempo real y evitar que escanees muy lejos del recinto.
