import { BarChart3, Calendar, CreditCard, Globe2, History, Link2, Mail, Palette, RadioTower, Settings, Shield, ShieldCheck, Store, Ticket, Users, Webhook, Workflow, Zap, QrCode } from 'lucide-react';
import { canAccessScanner, canUseCashless, canUseEventSection } from '../../utils/access';
import { getEventAdministrativeStatusLabel } from '../../utils/eventCompletion';

const ROLE_SCOPES = ['admin', 'owner', 'superadmin'];

export const eventNavigationTemplate = [
  { type: 'section', label: 'Preparar' },
  {
    to: (eventId) => `/event/${eventId}/readiness`,
    label: 'Revisión del evento',
    icon: History,
    show: (user) => ROLE_SCOPES.includes(user?.accessScope) && canUseEventSection(user, 'event.stats.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/public-page`,
    label: 'Página pública',
    icon: Globe2,
    show: (user) => ROLE_SCOPES.includes(user?.accessScope) || canUseEventSection(user, 'event.form.manage'),
  },
  {
    to: (eventId) => `/event/${eventId}/staff`,
    label: 'Equipo',
    icon: Zap,
    show: (user) => canUseEventSection(user, 'staff.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/automations`,
    label: 'Automatizaciones',
    icon: Workflow,
    show: (user) => ROLE_SCOPES.includes(user?.accessScope),
  },
  {
    type: 'group',
    label: 'Configuración',
    icon: Settings,
    show: (user) => ROLE_SCOPES.includes(user?.accessScope),
    children: [
      { to: (eventId) => `/event/${eventId}/settings?tab=general`, label: 'General', icon: ShieldCheck },
      { to: (eventId) => `/event/${eventId}/settings?tab=tickets`, label: 'Entradas y precios', icon: Ticket },
      { to: (eventId) => `/event/${eventId}/settings?tab=billing`, label: 'Cobros', icon: CreditCard },
      { to: (eventId) => `/event/${eventId}/settings?tab=communication`, label: 'Comunicación', icon: Mail },
      { to: (eventId) => `/event/${eventId}/settings?tab=integrations`, label: 'Integraciones', icon: Link2 },
    ],
  },
  { type: 'section', label: 'Gestionar' },
  {
    to: (eventId) => `/event/${eventId}`,
    label: 'Inscripciones',
    icon: Users,
    show: (user) => canUseEventSection(user, 'registrations.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/reports`,
    label: 'Reportes',
    icon: BarChart3,
    show: (user) => canUseEventSection(user, 'event.stats.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/audit`,
    label: 'Auditoría',
    icon: History,
    show: (user) => canUseEventSection(user, 'audit.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/cashless`,
    label: 'Comercios',
    icon: Store,
    show: (user) => canUseCashless(user),
  },
  { type: 'section', label: 'Operar' },
  {
    to: (eventId) => `/event/${eventId}/operations`,
    label: 'Operación en vivo',
    icon: RadioTower,
    premium: true,
    show: (user) => ROLE_SCOPES.includes(user?.accessScope) || canUseEventSection(user, 'location.read'),
  },
  {
    to: (eventId) => `/event/${eventId}/scanner`,
    label: 'Scanner',
    icon: QrCode,
    show: (user) => canAccessScanner(user),
  },
];

export function buildEventNavigation(eventId, user) {
  const links = eventNavigationTemplate.flatMap((item) => {
    if (item.type === 'section') return [{ ...item }];
    if (item.show && !item.show(user)) return [];
    if (item.type === 'group') {
      return [{ type: 'group', label: item.label, icon: item.icon, children: item.children.map((child) => ({ to: child.to(eventId), label: child.label, icon: child.icon })) }];
    }
    return [{ to: item.to(eventId), label: item.label, icon: item.icon, premium: item.premium }];
  });

  if (['superadmin', 'admin', 'owner'].includes(user?.accessScope)) {
    links.unshift({
      to: user.accessScope === 'superadmin' ? '/superadmin/events' : '/dashboard',
      label: 'Todos los eventos',
      icon: Calendar,
    });
  }
  return links;
}

export function buildOrganizationNavigation() {
  return [
    { to: '/dashboard', label: 'Mis Eventos', icon: Calendar },
    { type: 'group', label: 'Identidad', icon: Users, children: [
      { to: '/participants', label: 'Participantes', icon: Users },
      { to: '/identity-review', label: 'Revisión de identidad', icon: Users },
      { to: '/card-print-history', label: 'Carnets y lotes', icon: History },
      { to: '/card-templates', label: 'Diseño de carnets', icon: CreditCard },
    ] },
    { type: 'section', label: 'Análisis y pagos' },
    { to: '/operations/pending', label: 'Operaciones pendientes', icon: History },
    { to: '/reports', label: 'Reportes', icon: BarChart3 },
    { to: '/finance/payments', label: 'Pagos online', icon: CreditCard },
    { type: 'section', label: 'Organización' },
    { type: 'group', label: 'Workspace', icon: Settings, children: [
      { to: '/settings/billing', label: 'Plan y facturación', icon: CreditCard },
      { to: '/settings/identity', label: 'Marca y comunicaciones', icon: Palette },
      { to: '/settings/security', label: 'Seguridad de la organización', icon: Shield },
      { to: '/settings/integrations', label: 'Integraciones', icon: Webhook },
      { to: '/settings/automations', label: 'Automatizaciones', icon: Zap },
    ] },
  ];
}

export function eventContextStatusLabel(status) {
  return getEventAdministrativeStatusLabel(status);
}

export function legacyAttendanceControlsPath(eventId, search = '') {
  const query = String(search || '');
  return `/event/${encodeURIComponent(eventId)}/operations/attendance${query.startsWith('?') ? query : ''}`;
}
