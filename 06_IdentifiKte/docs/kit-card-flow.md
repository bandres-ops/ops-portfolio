# Retiro de kits y carnet permanente

El QR que se envía por correo identifica una inscripción a un evento y sirve
para retirar su kit. El QR del carnet identifica un perfil de participante de
la organización; su vigencia no concede acceso a eventos sin inscripción pagada.

## Operación del personal

1. Emitir e imprimir el carnet desde el perfil correcto del participante.
2. En el escáner web, elegir **Retiro de kits** y escanear el QR del correo.
3. Revisar el nombre y número de carnet que muestra el sistema.
4. Escanear el carnet que se entrega dentro del kit. El sistema verifica que
   ambos códigos correspondan al mismo perfil y registra la entrega una sola vez.
5. Para ingresar, elegir **Ingreso con carnet** y escanear el carnet. Se comprueban
   credencial activa, organización, inscripción del evento y pago vigente.

El retiro del kit no marca `checked_in`. La entrega guarda evento, inscripción,
perfil, carnet, credencial, operador y fecha en un registro inmutable. Un fallo
al registrar la entrega del carnet revierte también el retiro del kit.

Se necesita conexión al servidor. Una caché antigua de QRs del correo no autoriza
ingresos. Los escáneres de ingreso y controles de asistencia rechazan esos QRs
con `kit_only`; el QR del correo sigue siendo válido en el retiro de kits.

## Inscripciones siguientes

- En el formulario público se puede fotografiar/cargar el QR del carnet vigente
  o pegar su contenido para reutilizar el perfil en el nuevo evento.
- En un alta manual, un administrador puede buscar y seleccionar un participante
  existente antes de crear la inscripción.
- En importaciones administrativas se admite `card_number`, `numero_carnet` o
  `carnet`. Se reutiliza el perfil del número indicado dentro de la organización.
  Un número desconocido o un conflicto con una inscripción existente bloquea la
  importación para evitar una asociación silenciosa.
- Una dirección de correo compartida nunca fusiona identidades automáticamente.
- Si una inscripción existente quedó asociada a un perfil nuevo, un administrador
  puede corregirla en sus detalles seleccionando el perfil del carnet y un motivo.
  Se exige el perfil anterior esperado; se bloquea la corrección si ya hubo kit,
  ingreso, asistencia o credenciales asociadas al perfil original.

Revocar, cancelar o reemplazar un carnet conserva el perfil, su identidad y las
inscripciones. Una reposición genera otra credencial y revoca la anterior. El
recibo del kit conserva la referencia a la credencial entregada originalmente.
El carnet tiene alcance dentro de su organización, no entre organizaciones.

## Instalación y validación

Aplicar la migración `0132_registration_kit_pickups` antes de publicar la API y
el frontend coordinadamente. No modifica inscripciones, QRs previamente enviados
ni identidades existentes. El personal debe usar la nueva operación de retiro de
kits. Las versiones anteriores del cliente deben actualizarse: el servidor ya
no acepta QRs del correo como ingreso.

Prueba aislada: `node --test scripts/tests/kitCardFlow.cjs` desde la carpeta API.
Requiere PGlite como herramienta de prueba (`IDK_TEST_PGLITE_MODULE` puede apuntar
a su entrada CJS) y Zod (`IDK_TEST_ZOD_MODULE` opcional). La prueba crea PostgreSQL
en memoria, aplica las migraciones de credenciales, asistencia, carnets y kits,
y ejecuta los servicios/controladores con SQL real. No utiliza `DATABASE_URL`.
Las dependencias ajenas al flujo se sustituyen; no reemplaza la suite HTTP ni
las pruebas visuales completas de la aplicación.
