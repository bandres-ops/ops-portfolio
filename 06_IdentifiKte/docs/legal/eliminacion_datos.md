# Política de Eliminación de Datos (Derecho al Olvido)

En cumplimiento con el RGPD y la Ley N° 25.326 de Argentina, IdentifiKte garantiza el derecho a la supresión de datos (Derecho al Olvido).

## 1. Proceso para Asistentes (B2C)
Si usted es un comprador de tickets y desea que sus datos sean eliminados del sistema:
1. Deberá enviar un correo a `privacy@identifikte.com` adjuntando copia de su DNI para acreditar identidad.
2. IdentifiKte notificará al Organizador respectivo (Responsable del Tratamiento).
3. En un plazo máximo de 10 días hábiles, ejecutaremos un "Soft-Delete Anonimizado". Esto significa que su nombre, email y DNI serán reemplazados por un hash irreversible (`deleted_user_xyz`), garantizando su anonimato sin romper la integridad de la base de datos de ventas del Organizador.

**Excepciones:** No podremos eliminar sus datos si usted tiene entradas válidas para un evento futuro (hasta que el evento ocurra o se reembolse) o si existe una disputa financiera (contracargo en MercadoPago) abierta.

## 2. Proceso para Organizadores (B2B)
Si un cliente SaaS desea cerrar su cuenta y eliminar la organización completa:
1. El propietario de la organización debe solicitar la baja técnica desde su panel o vía soporte.
2. IdentifiKte procederá al borrado de su Tenant completo (eventos, tickets, roles de staff).
3. Los datos de facturación e historial de pagos de la plataforma se mantendrán conforme a las obligaciones legales tributarias (ver Política de Retención).

## 3. Disposición de Backups
Toda solicitud de eliminación impactará en la base de datos de producción (activa). IdentifiKte aclara que los datos podrían permanecer temporalmente en archivos de respaldo (backups) cifrados y fuera de línea durante un máximo de 30 días, tras los cuales se sobreescribirán automáticamente.
