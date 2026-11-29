const { hasPermission, buildEventPermissions, ROLE_DEFAULT_PERMISSIONS } = require('../../middleware/auth');
const check = (id, title, status, count, detail) => ({ id, title, status, count, detail });
const section = (id, title, href, checks) => ({ id, title, href, checks });
const statusFor = count => count > 0 ? 'attention' : 'ok';
const scannerEnabled = row => row.status === 'active' && row.user_status === 'active' && Boolean(row.user_id)
  && hasPermission(buildEventPermissions(ROLE_DEFAULT_PERMISSIONS[row.role] || ROLE_DEFAULT_PERMISSIONS.checker, row.permissions), 'scanner.access');

const paymentChecks = row => [
  check('payments.pending', 'Pagos pendientes', statusFor(row.pending), row.pending, 'Revisá las inscripciones que todavía no tienen el pago aprobado.'),
  check('payments.failed', 'Pagos fallidos o rechazados', statusFor(row.failed), row.failed, 'No se cuentan como participantes habilitados por esta revisión.'),
  check('payments.qr', 'Inscripciones pagadas sin QR de retiro de kit', row.missing_qr ? 'blocked' : 'ok', row.missing_qr, 'Revisá el caso antes de reenviar. Esta pantalla no emite ni cambia códigos.'),
  check('payments.reconciliation', 'Conciliaciones que requieren revisión', statusFor(row.reconciliation), row.reconciliation, 'Incluye diferencias detectadas y verificaciones automáticas agotadas.'),
];
const emailChecks = (row, other) => [
  check('emails.failed', 'Último envío de QR fallido', statusFor(row.failed), row.failed, 'Un reenvío posterior correcto reemplaza el fallo anterior para este control.'),
  check('emails.queued', 'QR pendientes de envío', statusFor(row.queued), row.queued, 'Incluye trabajos en espera o en proceso.'),
  check('emails.untracked', 'Sin envío de QR trazable', row.untracked ? 'unverified' : row.eligible ? 'ok' : 'not_applicable', row.untracked, 'La ausencia de un trabajo no demuestra que un correo histórico nunca se haya enviado.'),
  check('emails.other', 'Otros envíos fallidos asociados al evento', statusFor(other.failed), other.failed, 'Revisa recordatorios y comunicaciones identificables por evento o inscripción.'),
  check('emails.otherQueued', 'Otras comunicaciones en cola', statusFor(other.queued), other.queued, 'Se muestran únicamente trabajos vinculados a este evento.'),
];
const cardChecks = (row, unlinked) => [
  check('cards.unlinked', 'Inscripciones pagadas sin perfil vinculado', statusFor(unlinked), unlinked, 'Verificá la identidad antes de vincular perfiles. Estas inscripciones no están incluidas en la cobertura de carnets por perfil.'),
  check('cards.coverage', 'Perfiles pagados sin carnet emitido', row.issued ? statusFor(row.missing) : 'unverified', row.missing,
    'Los carnets no son obligatorios en todos los eventos. Si los usás, verificá la cobertura; no se generan automáticamente.'),
  check('cards.inactive', 'Carnets cancelados o sin credencial activa', statusFor(row.inactive), row.inactive, 'El perfil del participante se conserva; revisá si corresponde un reemplazo.'),
  check('cards.printed', 'Impresión vigente sin confirmar', statusFor(row.unprinted), row.unprinted, 'Se valida contra la credencial activa y la revisión actual de los datos. Descargar PDF no confirma impresión.'),
];
const teamChecks = (rows, paidCount) => {
  const enabled = rows.filter(scannerEnabled).length;
  const inactive = rows.filter(row => row.status === 'active' && (!row.user_id || row.user_status !== 'active')).length;
  return [
    check('team.scanners', 'Equipo habilitado para escanear', enabled ? 'ok' : paidCount ? 'attention' : 'unverified', enabled, 'Comprueba asignación al evento, cuenta activa y permiso efectivo de scanner.'),
    check('team.accounts', 'Asignaciones activas sin cuenta habilitada', statusFor(inactive), inactive, 'Revisá invitaciones pendientes o usuarios desactivados.'),
    check('team.devices', 'Padrón offline, cámara y batería', 'unverified', null, 'La disponibilidad del padrón y los permisos viven en cada dispositivo. El equipo debe abrir el scanner, descargar el padrón y comprobar cámara y batería; el servidor no puede certificarlos.'),
  ];
};
const summarize = sections => {
  const counts = { ok: 0, attention: 0, blocked: 0, unverified: 0, not_applicable: 0 };
  for (const item of sections.flatMap(value => value.checks)) counts[item.status]++;
  const status = ['blocked', 'attention', 'unverified'].find(key => counts[key] > 0) || 'ok';
  return { status, counts };
};
const buildEventReadiness = ({ event, counters, data, checkedAt }) => {
  const eventPath = `/event/${event.id}`;
  const sections = [
    section('payments', 'Pagos', eventPath, paymentChecks(counters.payments)),
    section('emails', 'Correos', eventPath, emailChecks(counters.emails, counters.otherEmails)),
    section('data', 'Datos de participantes', eventPath, [
      check('data.incomplete', 'Inscripciones con datos incompletos o inválidos', statusFor(data.incomplete), data.incomplete, 'Se utiliza la validación del formulario vigente, incluidas sus condiciones. Los registros cancelados o reembolsados se excluyen.'),
      check('data.identity', 'Nombres distintos entre perfil e inscripción', statusFor(data.nameMismatch), data.nameMismatch, 'Respeta las correcciones administrativas explícitas del nombre del carnet.'),
      check('data.coverage', 'Cobertura de la revisión de datos', data.truncated ? 'unverified' : 'ok', data.reviewed, data.truncated ? 'Se revisaron los primeros 10.000 registros. El resultado es parcial.' : 'Se revisaron todos los registros activos aplicables.'),
    ]),
    section('cards', 'Carnets', `/participants?eventId=${event.id}`, cardChecks(counters.cards, counters.payments.unlinked || 0)),
    section('team', 'Preparación del equipo', `${eventPath}/staff`, teamChecks(counters.staff, counters.payments.paid)),
  ];
  return { event: { id: event.id, name: event.name, status: event.status, startDate: event.start_date }, checkedAt,
    summary: summarize(sections), sections, dataSamples: data.samples,
    note: 'Consulta de preparación basada en datos registrados. No autoriza accesos, no bloquea el evento y no confirma entrega real de correos ni condiciones físicas de los dispositivos.' };
};
module.exports = { buildEventReadiness, summarize, scannerEnabled };
