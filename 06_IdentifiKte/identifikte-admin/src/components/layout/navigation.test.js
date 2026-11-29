import { describe, expect, it } from 'vitest';
import { buildEventNavigation, buildOrganizationNavigation, eventContextStatusLabel, legacyAttendanceControlsPath } from './navigation';

describe('contextual navigation', () => {
  it('groups event work by task while keeping the event id in every event route', () => {
    const links = buildEventNavigation('event-7', { accessScope: 'owner', role: 'owner', permissions: { '*': true } });
    const labels = links.map(({ label }) => label);

    expect(labels).toEqual([
      'Todos los eventos',
      'Preparar', 'Revisión del evento', 'Página pública', 'Equipo', 'Automatizaciones', 'Configuración',
      'Gestionar', 'Inscripciones', 'Reportes', 'Auditoría', 'Comercios',
      'Operar', 'Operación en vivo',
    ]);
    expect(links.filter((link) => link.to).every((link) => !link.to.startsWith('/event/') || link.to.includes('/event/event-7'))).toBe(true);
    expect(links.some((link) => link.to === '/event/event-7/attendance-controls')).toBe(false);
  });

  it('keeps report analysis and online payments as separate organization destinations', () => {
    const links = buildOrganizationNavigation();
    expect(links.find((link) => link.label === 'Reportes')?.to).toBe('/reports');
    expect(links.find((link) => link.label === 'Pagos online')?.to).toBe('/finance/payments');
    expect(links.find((link) => link.label === 'Operaciones pendientes')?.to).toBe('/operations/pending');
    expect(links.find((link) => link.label === 'Participantes')?.to).toBe('/participants');
    expect(links.find((link) => link.label === 'Revisión de identidad')?.to).toBe('/identity-review');
    expect(links.find((link) => link.label === 'Historial de lotes')?.to).toBe('/card-print-history');
    expect(links.find((link) => link.label === 'Diseño de carnets')?.to).toBe('/card-templates');
  });

  it('keeps old attendance links and translates real event states without implying the event is live', () => {
    expect(legacyAttendanceControlsPath('event-7', '?control=one')).toBe('/event/event-7/operations/attendance?control=one');
    expect(eventContextStatusLabel('active')).toBe('Estado administrativo: Activo');
    expect(eventContextStatusLabel('finished')).toBe('Estado administrativo: Finalizado');
    expect(eventContextStatusLabel('cancelled')).toBe('Estado administrativo: Cancelado');
  });

  it('does not expose navigation links outside the permissions present on the user', () => {
    const links = buildEventNavigation('event-8', {
      accessScope: 'event_member',
      eventId: 'event-8',
      role: 'staff',
      staffId: 'staff-8',
      permissions: { 'registrations.read': true },
    });
    const destinations = links.filter((link) => link.to).map((link) => link.to);
    expect(destinations).toEqual(['/event/event-8']);
  });
});
