import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { isEventEnded } from '../eventCompletion';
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
