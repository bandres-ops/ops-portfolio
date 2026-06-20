// ─── Permisos disponibles ─────────────────────────────────────────────────────

export const PERMISSION_METADATA = [
  {
    key: 'registrations.read',
    label: 'Ver Inscripciones',
    desc: 'Permite ver la lista de asistentes e inscripciones.',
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
];

// ─── Permisos por defecto según rol ───────────────────────────────────────────

export const DEFAULT_ROLE_PERMISSIONS = {
  checker: {
    'registrations.read': true,
    'registrations.mark_paid': true,
  },
  lead: {
    'registrations.read': true,
    'registrations.mark_paid': true,
    'registrations.cancel': true,
    'event.stats.read': true,
    'staff.read': true,
  },
  coordinator: {
    'registrations.read': true,
    'registrations.mark_paid': true,
    'registrations.cancel': true,
    'event.stats.read': true,
    'staff.read': true,
    'staff.create': true,
    'staff.update': true,
    'staff.delete': true,
  },
};

// ─── Labels visuales ──────────────────────────────────────────────────────────

export const ROLE_LABELS = {
  coordinator: { label: 'Coordinador', className: 'badge-coordinator' },
  lead: { label: 'Supervisor', className: 'badge-lead' },
  checker: { label: 'Controlador', className: 'badge-checker' },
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
];

export const STATUS_OPTIONS = [
  { value: 'active', label: 'Activo' },
  { value: 'inactive', label: 'Inactivo' },
  { value: 'suspended', label: 'Suspendido' },
];
