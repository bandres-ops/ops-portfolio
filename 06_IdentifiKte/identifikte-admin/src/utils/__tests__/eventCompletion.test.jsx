import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { getEventAdministrativeStatusLabel, getEventRegistrationStatusLabel, getEventTemporalStatusLabel, isEventEnded } from '../eventCompletion';
import RegistrationClosedNotice from '../../components/registration/RegistrationClosedNotice';

describe('public event completion state', () => {
  const now = new Date('2026-10-19T12:00:00.000Z');

  it('closes an event with the official finished status regardless of capacity', () => {
    expect(isEventEnded({ status: 'finished', endDate: '2026-10-20T12:00:00.000Z' }, now)).toBe(true);
  });

  it('closes an active event after its scheduled end and leaves a future event open', () => {
    expect(isEventEnded({ status: 'active', endDate: '2026-10-19T11:59:59.000Z' }, now)).toBe(true);
    expect(isEventEnded({ status: 'active', endDate: '2026-10-20T12:00:00.000Z' }, now)).toBe(false);
  });

  it('keeps non-active states outside automatic date closure', () => {
    expect(isEventEnded({ status: 'draft', endDate: '2020-01-01T00:00:00Z' }, now)).toBe(false);
  });

  it('presents temporal status separately from the administrative status', () => {
    expect(getEventTemporalStatusLabel({ status: 'active', start_date: '2026-10-01T00:00:00Z', end_date: '2026-10-18T00:00:00Z' }, now)).toBe('Finalizado por fecha');
    expect(getEventTemporalStatusLabel({ status: 'active', start_date: '2026-10-20T00:00:00Z' }, now)).toBe('Programado');
    expect(getEventTemporalStatusLabel({ status: 'active', start_date: '2026-10-01T00:00:00Z', end_date: '2026-10-21T00:00:00Z' }, now)).toBe('En curso por fecha');
    expect(getEventTemporalStatusLabel({ status: 'finished', start_date: '2026-10-01T00:00:00Z', end_date: '2026-10-21T00:00:00Z' }, now)).toBe('En curso por fecha');
    expect(getEventTemporalStatusLabel({ status: 'active', start_date: '2026-10-01T00:00:00Z' }, now)).toBe('Inicio transcurrido · fin sin confirmar');
    expect(getEventTemporalStatusLabel({ status: 'cancelled', end_date: '2020-01-01T00:00:00Z' }, now)).toBeNull();
    expect(getEventTemporalStatusLabel({ status: 'active', start_date: '2026-10-01T00:00:00Z', end_date: 'invalid' }, now)).toBe('Inicio transcurrido · fin sin confirmar');
  });

  it('labels administrative and registration availability as separate dimensions', () => {
    expect(getEventAdministrativeStatusLabel('active')).toBe('Estado administrativo: Activo');
    expect(getEventRegistrationStatusLabel({ status: 'active', start_date: '2026-10-20T00:00:00Z' }, now)).toBe('Inscripciones habilitadas por estado y fecha');
    expect(getEventRegistrationStatusLabel({ status: 'active', end_date: '2026-10-19T11:00:00Z' }, now)).toBe('Inscripciones cerradas por fecha');
    expect(getEventRegistrationStatusLabel({ status: 'cancelled' }, now)).toBe('Inscripciones no habilitadas por estado');
  });

  it('shows organization-specific farewell and only configured safe official links', () => {
    render(<RegistrationClosedNotice
      organizationName="Club del Camino"
      socialLinks={{ instagram: 'https://instagram.com/club', website: 'https://club.example', facebook: 'javascript:alert(1)' }}
    />);
    expect(screen.getByRole('heading', { name: '¡Este evento ya finalizó!' })).toBeTruthy();
    expect(screen.getByText('Club del Camino')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Instagram/ }).getAttribute('href')).toBe('https://instagram.com/club');
    expect(screen.getByRole('link', { name: /Sitio oficial/ }).getAttribute('href')).toBe('https://club.example/');
    expect(screen.queryByRole('link', { name: /Facebook/ })).toBeNull();
  });

  it('does not show any channel links when the organization has none configured', () => {
    render(<RegistrationClosedNotice organizationName="Otra organización" />);
    expect(screen.getByText('Otra organización')).toBeTruthy();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
