// ─── Permisos disponibles ─────────────────────────────────────────────────────

export const PERMISSION_METADATA = [
  { key: 'audit.read', label: 'Ver Auditoría', desc: 'Permite consultar el historial de acciones del evento.', group: 'Evento' },
  { key: 'event.form.manage', label: 'Ver y administrar Formulario', desc: 'Permite acceder al formulario de inscripción y modificar sus campos.', group: 'Evento' },
  {
    key: 'registrations.read',
    label: 'Ver Inscripciones',
    desc: 'Permite ver la lista de asistentes e inscripciones.',
    group: 'Inscripciones',
  },
  {
    key: 'scanner.access',
    label: 'App de Escáner (Control de Acceso)',
    desc: 'Permite acceder a la app de escáner para escanear y validar QR.',
    group: 'Inscripciones',
  },
  {
    key: 'registrations.mark_paid',
    label: 'Registrar Pagos',
    desc: 'Permite marcar una inscripción pendiente como pagada.',
    group: 'Inscripciones',
  },
  {
    key: 'registrations.cancel',
    label: 'Cancelar Inscripciones',
    desc: 'Permite reembolsar/cancelar una inscripción del evento.',
    group: 'Inscripciones',
  },
  {
    key: 'event.stats.read',
    label: 'Ver Estadísticas',
    desc: 'Permite acceder a los reportes y estadísticas financieras del evento.',
    group: 'Evento',
  },
  {
    key: 'location.read',
    label: 'Mapa Operativo (Ver)',
    desc: 'Permite acceder al mapa en vivo para monitorear al staff.',
    group: 'Evento',
  },
  {
    key: 'incident.view',
    label: 'Ver Incidentes',
    desc: 'Permite consultar incidentes propios o asignados dentro de la operación en vivo.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'incident.create',
    label: 'Crear Incidentes',
    desc: 'Permite registrar incidentes operativos.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'incident.update_own',
    label: 'Editar Incidentes Propios',
    desc: 'Permite actualizar el estado de incidentes creados por la persona.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'incident.change_severity',
    label: 'Cambiar Severidad',
    desc: 'Permite modificar la severidad de un incidente.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'incident.assign',
    label: 'Asignar Incidentes',
    desc: 'Permite asignar o quitar la asignación de un incidente.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'incident.resolve',
    label: 'Resolver Incidentes',
    desc: 'Permite resolver o cancelar incidentes.',
    group: 'Operación en vivo · Incidentes',
  },
  {
    key: 'staff.read',
    label: 'Ver Staff',
    desc: 'Permite listar los miembros del staff y sus roles.',
    group: 'Staff',
  },
  {
    key: 'staff.create',
    label: 'Agregar Staff',
    desc: 'Permite invitar nuevos miembros de staff al evento.',
    group: 'Staff',
  },
  {
    key: 'staff.update',
    label: 'Editar Staff',
    desc: 'Permite modificar roles y permisos de staff existente.',
    group: 'Staff',
  },
  {
    key: 'staff.delete',
    label: 'Desactivar Staff',
    desc: 'Permite revocar el acceso de staff al evento.',
    group: 'Staff',
  },
  {
    key: 'cashless.access',
    label: 'Comercios (Cashless)',
    desc: 'Permite ver y administrar los comercios del evento.',
    group: 'Comercios',
  },
];

// ─── Permisos por defecto según rol ───────────────────────────────────────────

export const DEFAULT_ROLE_PERMISSIONS = {
  kiosk: {
    'registrations.read': true,
    'event.stats.read': true,
  },
  checker: {
    'registrations.read': true,
    'registrations.mark_paid': true,
    'scanner.access': true,
    'incident.view': true,
    'incident.create': true,
    'incident.update_own': true,
  },
  lead: {
    'event.form.manage': true,
    'registrations.read': true,
    'registrations.mark_paid': true,
    'registrations.cancel': true,
    'event.stats.read': true,
    'location.read': true,
    'staff.read': true,
    'scanner.access': true,
    'incident.view': true,
    'incident.create': true,
    'incident.update_own': true,
    'incident.resolve': true,
  },
  coordinator: {
    'event.form.manage': true,
    'registrations.read': true,
    'registrations.mark_paid': true,
    'registrations.cancel': true,
    'event.stats.read': true,
    'location.read': true,
    'staff.read': true,
    'staff.create': true,
    'staff.update': true,
    'staff.delete': true,
    'scanner.access': true,
    'incident.view': true,
    'incident.create': true,
    'incident.update_own': true,
    'incident.change_severity': true,
    'incident.assign': true,
    'incident.resolve': true,
  },
};

// ─── Labels visuales ──────────────────────────────────────────────────────────

export const ROLE_LABELS = {
  coordinator: { label: 'Coordinador', className: 'badge-coordinator' },
  lead: { label: 'Supervisor', className: 'badge-lead' },
  checker: { label: 'Controlador', className: 'badge-checker' },
  kiosk: { label: 'Kiosco', className: 'badge-default' },
};

export const STATUS_LABELS = {
  active: { label: 'Activo', className: 'badge-success' },
  inactive: { label: 'Inactivo', className: 'badge-default' },
  suspended: { label: 'Suspendido', className: 'badge-error' },
};

export const ROLE_OPTIONS = [
  { value: 'checker', label: 'Controlador (Checker)' },
  { value: 'lead', label: 'Supervisor (Lead)' },
  { value: 'coordinator', label: 'Coordinador (Coordinator)' },
  { value: 'kiosk', label: 'Solo Lectura (Kiosco)' },
];

export const STATUS_OPTIONS = [
  { value: 'active', label: 'Activo' },
  { value: 'inactive', label: 'Inactivo' },
  { value: 'suspended', label: 'Suspendido' },
];
