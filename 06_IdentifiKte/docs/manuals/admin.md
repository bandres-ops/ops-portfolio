# Manual del Administrador (Organizador) 🏢

El rol **Admin** está diseñado para los productores o dueños de eventos. 

## 🎟️ Gestión de Eventos
1. Ve a **Mis Eventos** en el Dashboard (`identifikte-admin`).
2. Haz clic en **Nuevo Evento**. 
3. Define Nombre, Fecha, Lugar y Capacidad. ¡Importante! El evento debe estar en estado *Publicado* para que los asistentes lo vean.

## 📝 Form Builder (Formularios Dinámicos)
Si requieres recolectar información específica (ej. Alergias, Talla de Remera, Documento extra) al momento de la venta:
1. Dentro de un Evento, ve a la solapa **Formulario**.
2. Usa el generador dinámico para agregar campos (Texto, Dropdown, Checkbox).
3. Marca si son obligatorios o no.

## 👥 Equipo de Control (Staff)
Tú orquestas a tu propio equipo de seguridad.
1. Navega a **Staff** y añade cuentas para los encargados de los molinetes.
2. Al crearlos, bríndales su Email y Password.
3. Ellos ingresarán a la app móvil separada (`staff-mobile`) con estas credenciales.

## 💵 MercadoPago y Ventas
Para que las ventas se procesen, el backend asume tu `ACCESS_TOKEN` y `WEBHOOK`. Asegúrate de tener los precios correctos configurados en cada *Tipo de Ticket*. 

## 📊 Monitoreo en Tiempo Real
Durante el día del evento:
1. Abre el **Dashboard del Evento**.
2. Podrás ver en tiempo real la cantidad de Asistentes Validados vs Ausentes gracias a la sincronización por WebSockets de los dispositivos Staff.
